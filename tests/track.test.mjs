// round 48: api/track.js — анонімна статистика інструментів
import test from "node:test";
import assert from "node:assert/strict";

process.env.SUPABASE_URL = "http://fake.supabase.local";
process.env.SUPABASE_SERVICE_ROLE_KEY = "x";

let rpcCalls = [];
globalThis.fetch = async (url, opts = {}) => {
  url = String(url);
  if (url.startsWith("http://fake.supabase.local/rest/v1/rpc/increment_tool_usage")) {
    rpcCalls.push(JSON.parse(opts.body));
    return new Response(null, { status: 204 });
  }
  throw new Error("unexpected fetch " + url);
};

const { default: handler, isValidUsage } = await import("../api/track.js");

const mkRes = () => ({
  code: 0,
  headers: {},
  setHeader(k, v) { this.headers[k] = v; },
  status(c) { this.code = c; return this; },
  end() { return this; },
});
const run = async (body, method = "POST") => {
  const res = mkRes();
  await handler({ method, body, headers: {} }, res);
  return res;
};

test("track: валідна подія → RPC increment_tool_usage, 204", async () => {
  rpcCalls = [];
  const r = await run({ tool: "compressVideo", event: "done" });
  assert.equal(r.code, 204);
  assert.deepEqual(rpcCalls, [{ p_tool: "compressVideo", p_event: "done" }]);
});

test("track: тіло рядком (sendBeacon без парсингу) теж приймається", async () => {
  rpcCalls = [];
  const r = await run(JSON.stringify({ tool: "home", event: "start" }));
  assert.equal(r.code, 204);
  assert.equal(rpcCalls.length, 1);
});

test("track: невідомий інструмент або подія → 204 без запису", async () => {
  rpcCalls = [];
  for (const body of [
    { tool: "nope", event: "done" },
    { tool: "home", event: "drop table" },
    { tool: { x: 1 }, event: "done" },
    "not json",
    null,
  ]) {
    assert.equal((await run(body)).code, 204);
  }
  assert.equal(rpcCalls.length, 0);
});

test("track: GET → 405", async () => {
  assert.equal((await run({}, "GET")).code, 405);
});

test("isValidUsage: білі списки", () => {
  assert.ok(isValidUsage("compressToSize", "limit"));
  assert.ok(!isValidUsage("compressToSize", "click"));
});
