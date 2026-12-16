export const foodTypes = [
  { key: "rice", name: "米饭/快餐", color: "#d4ebf3" },
  { key: "hotpot", name: "火锅", color: "#f9d1c3" },
  { key: "bbq", name: "烤肉", color: "#eee3d6" },
  { key: "noodles", name: "粉面", color: "#f9e9bc" },
  { key: "drink", name: "奶茶/饮品", color: "#d7ece3" },
  { key: "snack", name: "小吃", color: "#f9dfbf" },
  { key: "breakfast", name: "早餐", color: "#fff0bb" },
  { key: "night", name: "夜宵", color: "#e6daf4" },
  { key: "western", name: "西餐", color: "#daebd0" },
  { key: "sushi", name: "日料/韩餐", color: "#f5d9d6" },
  { key: "dessert", name: "甜品", color: "#fbe1df" },
  { key: "other", name: "其他", color: "#e8e4db" },
];
export const iconOptions = [
  ...foodTypes,
  { key: "burger", name: "汉堡", color: "#ffe6bd" },
  { key: "pizza", name: "披萨", color: "#d9ebd8" },
];
export function foodVisual(name = "", iconKey = null) {
  const chosen = iconOptions.find((item) => item.key === iconKey);
  if (chosen) return chosen;
  const rules = [
    ["火锅|麻辣烫", "hotpot"],
    ["烤肉|烧烤|烤串", "bbq"],
    ["粉|面|拉面", "noodles"],
    ["奶茶|饮品|咖啡|茶", "drink"],
    ["早餐|早饭|蛋", "breakfast"],
    ["夜宵", "night"],
    ["日料|韩餐|寿司", "sushi"],
    ["甜|蛋糕|冰淇淋", "dessert"],
    ["西餐|牛排", "western"],
    ["小吃|炸", "snack"],
    ["饭|快餐", "rice"],
  ];
  if (/汉堡/.test(name)) return { key: "burger", color: "#ffe6bd" };
  if (/披萨/.test(name)) return { key: "pizza", color: "#d9ebd8" };
  const match = rules.find(([pattern]) => new RegExp(pattern).test(name));
  return foodTypes.find((item) => item.key === (match?.[1] || "other"));
}
export function foodSrc(name, iconKey = null) {
  return `/static/food/${foodVisual(name, iconKey).key}.svg`;
}
