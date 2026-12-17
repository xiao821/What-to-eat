export function localDate(value) {
  const d = new Date(value);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function recordPayload(form, price, date, original = null) {
  const amount = String(price).trim();
  if (amount && !/^\d+(\.\d{1,2})?$/.test(amount))
    throw new Error("价格最多保留两位小数。");
  const cents = amount ? Math.round(Number(amount) * 100) : null;
  if (
    cents !== null &&
    (!Number.isSafeInteger(cents) || cents < 0 || cents > 99999900)
  )
    throw new Error("价格格式不正确。");
  // Editing the price or notes must preserve the original meal timestamp.
  const eatenAt =
    original && localDate(original.eaten_at) === date
      ? original.eaten_at
      : new Date(`${date}T12:00:00`).toISOString();
  const payload = {
    ...form,
    dish_name: form.dish_name.trim(),
    shop_name: form.shop_name.trim(),
    price_cents: cents,
    eaten_at: eatenAt,
  };
  if (Array.isArray(form.dishes)) {
    payload.dishes = form.dishes.map((dish) => ({
      dish_name: String(dish.dish_name || "").trim(),
      category_id: dish.category_id || null,
      rating: dish.rating || "good",
      stall_name: String(dish.stall_name || "").trim(),
    }));
    if (payload.dishes.length) {
      payload.dish_name = payload.dishes[0].dish_name;
      payload.category_id = payload.dishes[0].category_id;
      payload.rating = payload.dishes[0].rating;
    }
  }
  return payload;
}
