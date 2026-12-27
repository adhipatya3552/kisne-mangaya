import { createServer } from "node:http";
import { randomBytes, createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createReadStream, mkdirSync, readdirSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { pipeline } from "node:stream";

const root = fileURLToPath(new URL("dist/", import.meta.url));
const types = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".html": "text/html",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".gz": "application/octet-stream",
  ".txt": "text/plain",
  ".pdf": "application/pdf",
  ".wav": "audio/wav",
};
const api = ["/api/create", "/api/open", "/api/revoke"];
const token = () => randomBytes(32).toString("base64url");
const hash = (s) => createHash("sha256").update(s).digest("hex");
function reply(res, code, data = {}) {
  res.writeHead(code, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(data));
}

export function makeServer({ dbFile, origin, now = Date.now, limit = 120 }) {
  const db = new DatabaseSync(dbFile);
  db.exec(
    "PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS cards (id TEXT PRIMARY KEY, owner TEXT UNIQUE, data TEXT NOT NULL, expires INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS expiry ON cards(expires)",
  );
  const purge = db.prepare("DELETE FROM cards WHERE expires<=?");
  purge.run(now());
  const timer = setInterval(() => {
    try {
      purge.run(now());
    } catch {
      console.error("Card cleanup will retry. Check database access.");
    }
  }, 60000).unref();
  const staticFiles = new Map();
  for (const f of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (f.isFile() && types[extname(f.name)]) {
      const full = join(f.parentPath, f.name);
      staticFiles.set("/" + relative(root, full).replaceAll("\\", "/"), full);
    }
  }
  const rates = new Map();
  let end = 0;
  const server = createServer(
    { requestTimeout: 12000, headersTimeout: 9000, maxHeaderSize: 8192 },
    async (req, res) => {
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; font-src 'self'; img-src 'self' blob: data:; media-src 'self'; connect-src 'self' blob:; worker-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'",
      );
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("X-Frame-Options", "DENY");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      res.setHeader(
        "Permissions-Policy",
        "microphone=(), geolocation=(), payment=(), camera=(self)",
      );
      if (origin?.startsWith("https:"))
        res.setHeader("Strict-Transport-Security", "max-age=31536000");
      const path = req.url;
      const here = origin || "http://127.0.0.1:" + server.address().port;
      const localAlias = here.replace("http://127.0.0.1:", "http://localhost:");
      const expected =
        req.headers.host === new URL(here).host ? here : localAlias;
      if (req.headers.host !== new URL(expected).host) return reply(res, 403);
      if (!api.includes(path)) {
        const file = staticFiles.get(path === "/" ? "/index.html" : path);
        if (!file || !["HEAD", "GET"].includes(req.method))
          return reply(res, 404);
        res.writeHead(200, {
          "Content-Type": types[extname(file)],
          "Cache-Control": path.startsWith("/assets/")
            ? "public,max-age=31536000,immutable"
            : "no-cache",
        });
        if (req.method === "HEAD") return res.end();
        return pipeline(createReadStream(file), res, () => {});
      }
      if (
        req.method !== "POST" ||
        req.headers.origin !== expected ||
        req.headers["content-type"] !== "application/json"
      )
        return reply(res, 403);
      if (now() >= end) {
        rates.clear();
        end = now() + 60000;
      }
      const client =
        req.socket.remoteAddress + (path === "/api/create" ? "new" : "use");
      const count = (rates.get(client) || 0) + 1;
      if (
        count > (path === "/api/create" ? Math.min(24, limit) : limit) ||
        rates.size > 10000
      )
        return reply(res, 429);
      rates.set(client, count);
      try {
        let size = 0,
          buffers = [];
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 4096) return reply(res, 413);
          buffers.push(chunk);
        }
        const input = JSON.parse(Buffer.concat(buffers).toString("utf8"));
        if (!input || typeof input !== "object" || Array.isArray(input))
          return reply(res, 400);
        purge.run(now());
        if (path === "/api/create") {
          const { data, hours } = input;
          if (
            ![1, 24, 72].includes(hours) ||
            typeof data !== "string" ||
            !/^[\w-]{48,3200}$/.test(data) ||
            Object.keys(input).length !== 2
          )
            return reply(res, 400);
          if (db.prepare("SELECT count(*) n FROM cards").get().n >= 10000)
            return reply(res, 503);
          const id = token(),
            owner = token(),
            expires = now() + hours * 3600000;
          db.prepare("INSERT INTO cards VALUES(?,?,?,?)").run(
            hash(id),
            hash(owner),
            data,
            expires,
          );
          return reply(res, 201, { id, owner, expires });
        }
        if (
          typeof input.token !== "string" ||
          !/^[\w-]{43}$/.test(input.token) ||
          Object.keys(input).length !== 1
        )
          return reply(res, 400);
        if (path === "/api/revoke") {
          db.prepare("DELETE FROM cards WHERE owner=?").run(hash(input.token));
          return reply(res, 200);
        }
        const row = db
          .prepare("SELECT data,expires FROM cards WHERE id=? AND expires>?")
          .get(hash(input.token), now());
        return row ? reply(res, 200, row) : reply(res, 404);
      } catch (err) {
        return reply(res, err instanceof SyntaxError ? 400 : 503);
      }
    },
  );
  server.setTimeout(15000);
  server.on("close", () => {
    clearInterval(timer);
    db.close();
  });
  return server;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const port = Number(process.env.PORT || 4173);
  const origin = process.env.PUBLIC_ORIGIN;
  if (
    origin &&
    (new URL(origin).origin !== origin || !origin.startsWith("https://"))
  )
    throw Error("PUBLIC_ORIGIN must be an HTTPS origin without a path");
  const dir = process.env.CARD_DIR || ".data";
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const server = makeServer({ dbFile: join(dir, "cards.sqlite"), origin });
  server.listen(
    port,
    origin ? process.env.HOST || "127.0.0.1" : "127.0.0.1",
    () =>
      console.log(
        "Kisne Mangaya · " +
          (origin || "http://127.0.0.1:" + server.address().port),
      ),
  );
}
