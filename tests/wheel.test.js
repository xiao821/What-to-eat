import test from "node:test";
import assert from "node:assert/strict";
import {
  wheelSegments,
  pickSegment,
  targetRotation,
  wheelBackground,
} from "../uniapp/lib/wheel.js";

test("weights divide the wheel and selection consistently, including large weights", () => {
  const segments = wheelSegments([
    { name: "面", weight: 1 },
    { name: "饭", weight: 29 },
  ]);
  assert.equal(segments[0].degrees, 12);
  assert.equal(pickSegment(segments, 0.03).name, "面");
  assert.equal(pickSegment(segments, 0.04).name, "饭");
  assert.equal(pickSegment(segments, 0.99999).name, "饭");
});

test("consecutive spins stop selected centers under the fixed top pointer", () => {
  const segments = wheelSegments([{ weight: 1 }, { weight: 2 }, { weight: 4 }]);
  let previous = 0;
  for (let i = 0; i < 1000; i++) {
    const chosen = pickSegment(segments, i / 1000);
    const rotation = targetRotation(previous, chosen.center);
    assert(rotation >= previous + 1800 - 1e-6);
    const residual = (rotation + chosen.center) % 360;
    assert(Math.min(residual, 360 - residual) < 1e-6);
    previous = rotation;
  }
});

test("a wheel with one option renders a full circle and always selects it", () => {
  const segments = wheelSegments([{ name: "唯一选项", weight: 1 }]);
  assert.equal(pickSegment(segments, 0.9).name, "唯一选项");
  assert(decodeURIComponent(wheelBackground(segments)).includes("<circle"));
});
