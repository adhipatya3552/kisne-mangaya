import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { makeServer } from "../server.mjs";

async function start(t, limit) {
  let time = 1;
  const s = makeServer({ dbFile: ":memory:", now: () => time, limit });
  s.listen(0, "127.0.0.1");
  await once(s, "listening");
  const origin = "http://127.0.0.1:" + s.address().port;
  t.after(async () => {
    s.close();
    await once(s, "close");
  });
  const post = (path, data, source = origin) =>
    fetch(origin + "/api/" + path, {
      method: "POST",
      headers: { "content-type": "application/json", origin: source },
      body: JSON.stringify(data),
    });
  return {
    post,
    advance: () => {
      time += 3600000;
    },
    origin,
  };
}
const blob = { data: "A".repeat(128), hours: 1 };
test("capabilities are distinct, access revoked or expired at the server", async (t) => {
  const { post, advance } = await start(t);
  const a = await (await post("create", blob)).json();
  assert.notEqual(a.id, a.owner);
  assert.equal((await post("open", { token: a.owner })).status, 404);
  await post("revoke", { token: a.id });
  const current = await (await post("open", { token: a.id })).json();
  assert.deepEqual(current, { data: blob.data, expires: 3600001 });
  await post("revoke", { token: a.owner });
  assert.equal((await post("open", { token: a.id })).status, 404);
  const b = await (await post("create", blob)).json();
  advance();
  assert.equal((await post("open", { token: b.id })).status, 404);
});
test("restrict body, methods, origin, static paths and headers", async (t) => {
  const { post, origin } = await start(t);
  assert.equal(
    (await post("create", blob, "https://other.invalid")).status,
    403,
  );
  for (const data of [
    null,
    { ...blob, hours: 999 },
    { ...blob, data: "test" },
    { ...blob, order: "123" },
  ])
    assert.equal((await post("create", data)).status, 400);
  assert.equal((await post("create", { data: "a".repeat(5000) })).status, 413);
  for (const path of [
    "/.data/cards.sqlite",
    "/package.json",
    "/src/main.tsx",
    "/server.mjs",
  ])
    assert.equal((await fetch(origin + path)).status, 404);
  const r = await fetch(origin + "/api/open");
  assert.equal(r.status, 403);
  assert.match(
    r.headers.get("content-security-policy"),
    /frame-ancestors 'none'/,
  );
  assert.equal(r.headers.get("referrer-policy"), "no-referrer");
  assert.equal(r.headers.get("cache-control"), "no-store");
});
test("rate limit resets", async (t) => {
  const { post, advance } = await start(t, 2);
  assert.equal((await post("create", blob)).status, 201);
  assert.equal((await post("create", blob)).status, 201);
  assert.equal((await post("create", blob)).status, 429);
  advance();
  assert.equal((await post("create", blob)).status, 201);
});
