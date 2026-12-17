import test from "node:test";
import assert from "node:assert/strict";
import { SessionCache } from "../uniapp/lib/session-cache.js";

test("fresh reads are reused, expired reads refresh, snapshots and returned values are isolated", async () => {
  let now = 0;
  const cache = new SessionCache({ now: () => now });
  let requests = 0;
  const load = () => cache.load("user-a", "records", async () => {
    requests++;
    return [{ name: "面" }];
  }, { ttl: 10, maxAge: 30 });
  const first = await load();
  first[0].name = "changed by page";
  assert.equal((await load())[0].name, "面");
  assert.equal(requests, 1);
  now = 11;
  assert.equal(cache.read("user-a", "records").fresh, false);
  await load();
  assert.equal(requests, 2);
  now = 42;
  assert.equal(cache.read("user-a", "records"), null);
});

test("simultaneous reads share a request and mutations supersede an older in-flight read", async () => {
  const cache = new SessionCache();
  const resolvers = [];
  const load = () => cache.load("a", "records", () => new Promise((resolve) => resolvers.push(resolve)), { ttl: 1000 });
  const first = load();
  const joined = load();
  await Promise.resolve();
  assert.equal(resolvers.length, 1);
  cache.invalidate((key) => key === "records");
  const afterWrite = load();
  await Promise.resolve();
  assert.equal(resolvers.length, 2);
  resolvers[0](["old"]);
  resolvers[1](["new"]);
  const results = await Promise.all([first, joined, afterWrite]);
  assert.deepEqual(results, [["new"], ["new"], ["new"]]);
  assert.deepEqual(cache.read("a", "records").data, ["new"]);
});

test("changing accounts drops cached data and rejects an old account's pending response", async () => {
  const cache = new SessionCache();
  let finish;
  const old = cache.load("a", "records", () => new Promise((resolve) => { finish = resolve; }), { ttl: 1000 });
  const rejected = assert.rejects(old, /登录状态已变化/);
  await Promise.resolve();
  assert.equal(cache.read("b", "records"), null);
  await cache.load("b", "records", async () => ["b"], { ttl: 1000 });
  finish(["a"]);
  await rejected;
  assert.deepEqual(cache.read("b", "records").data, ["b"]);
});

test("memory and entry limits evict old values without skipping the network result", async () => {
  const cache = new SessionCache({ maxBytes: 80, maxEntries: 2 });
  const load = (key, value) => cache.load("a", key, async () => value, { ttl: 1000 });
  await load("a", "a");
  await load("b", "b");
  await load("c", "c");
  assert.equal(cache.read("a", "a"), null);
  assert.equal(await load("large", "x".repeat(100)), "x".repeat(100));
  assert.equal(cache.read("a", "large"), null);
  assert.ok(cache.bytes <= 80 && cache.entries.size <= 2);
});
