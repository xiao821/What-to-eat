import test from "node:test";
import assert from "node:assert/strict";
import { recordPayload, localDate } from "../uniapp/lib/records.js";
import { foodVisual, foodSrc } from "../uniapp/lib/visuals.js";
const original = { eaten_at: "2026-12-15T04:20:51.012801Z" };
const form = {
  dish_name: " 酸汤面 ",
  shop_name: "包老爷",
  category_id: "x",
  rating: "ok",
  notes: "原备注",
  location_text: "店内",
};
test("editing price preserves notes, category, and exact original meal time", () => {
  const data = recordPayload(
    form,
    "18.50",
    localDate(original.eaten_at),
    original,
  );
  assert.equal(data.price_cents, 1850);
  assert.equal(data.eaten_at, original.eaten_at);
  assert.equal(data.notes, "原备注");
  assert.equal(data.dish_name, "酸汤面");
  assert.equal(data.category_id, "x");
});
test("empty price clears amount while zero remains a valid amount", () => {
  assert.equal(
    recordPayload(form, "", localDate(original.eaten_at), original).price_cents,
    null,
  );
  assert.equal(
    recordPayload(form, "0", localDate(original.eaten_at), original)
      .price_cents,
    0,
  );
  assert.throws(() => recordPayload(form, "18.555", "2026-12-15"), /两位小数/);
});
test("meal payload keeps each dish and its optional stall details", () => {
  const data = recordPayload({
    ...form,
    dishes: [
      { dish_name: "烤生蚝", category_id: "seafood", rating: "good", stall_name: "阿强档口" },
      { dish_name: "炒米粉", category_id: "noodles", rating: "ok", stall_name: "" },
    ],
  }, "86.5", "2026-12-17");
  assert.equal(data.price_cents, 8650);
  assert.equal(data.dish_name, "烤生蚝");
  assert.deepEqual(data.dishes, [
    { dish_name: "烤生蚝", category_id: "seafood", rating: "good", stall_name: "阿强档口" },
    { dish_name: "炒米粉", category_id: "noodles", rating: "ok", stall_name: "" },
  ]);
});
test("explicit category icon overrides name matching and old categories retain fallback", () => {
  assert.equal(foodVisual("酸汤面", "drink").key, "drink");
  assert.equal(foodVisual("酸汤面", null).key, "noodles");
  assert.equal(foodSrc("面", "burger"), "/static/food/burger.svg");
  assert.equal(foodVisual("酸汤面", "invalid").key, "noodles");
});
