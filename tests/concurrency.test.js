import test from "node:test";
import assert from "node:assert/strict";
import { forEachConcurrent } from "../uniapp/lib/concurrency.js";

test("a slow thumbnail does not block free workers and leaving stops queued work", async () => {
  const started = [];
  const releases = [];
  let active = true;
  const done = forEachConcurrent([0, 1, 2, 3, 4], 2, (item) => {
    started.push(item);
    return new Promise((resolve) => { releases[item] = resolve; });
  }, () => active);
  assert.deepEqual(started, [0, 1]);
  releases[1]();
  await Promise.resolve();
  assert.deepEqual(started, [0, 1, 2]);
  active = false;
  releases[0]();
  releases[2]();
  await done;
  assert.deepEqual(started, [0, 1, 2]);
});
