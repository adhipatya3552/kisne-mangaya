import { type Facts, validList } from "./domain.ts";
function encode(a: Uint8Array) {
  return btoa(String.fromCharCode(...a))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
function decode(s: string) {
  return Uint8Array.from(
    atob(s.replaceAll("-", "+").replaceAll("_", "/")),
    (c) => c.charCodeAt(0),
  );
}
export async function api(path: string, body: object) {
  const res = await fetch("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) throw Error(String(res.status));
  return res.json();
}
export async function create(list: Facts[], hours: number) {
  if (!validList(list)) throw Error("invalid");
  const secret = crypto.getRandomValues(new Uint8Array(32));
  const key = await crypto.subtle.importKey("raw", secret, "AES-GCM", false, [
    "encrypt",
  ]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(JSON.stringify(list)),
  );
  const data = encode(new Uint8Array([...iv, ...new Uint8Array(bytes)]));
  const { id, owner, expires } = await api("create", { data, hours });
  return {
    url: location.origin + "/#card=" + id + "." + encode(secret),
    owner: String(owner),
    expires: Number(expires),
  };
}
export async function read(fragment: string) {
  const m = /^#card=([\w-]{43})\.([\w-]{43})$/.exec(fragment);
  if (!m || encode(decode(m[2])) !== m[2]) throw Error("invalid");
  const { data, expires } = await api("open", { token: m[1] });
  const key = await crypto.subtle.importKey(
    "raw",
    decode(m[2]),
    "AES-GCM",
    false,
    ["decrypt"],
  );
  const bytes = decode(data);
  const raw = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.slice(0, 12) },
    key,
    bytes.slice(12),
  );
  const list: unknown = JSON.parse(new TextDecoder().decode(raw));
  if (
    !validList(list) ||
    !Number.isSafeInteger(expires) ||
    expires <= Date.now()
  )
    throw Error("invalid");
  return { list, expires: Number(expires) };
}
