CREATE TABLE meal_dishes (
  id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL REFERENCES food_records(id) ON DELETE CASCADE,
  category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  dish_name TEXT NOT NULL,
  rating TEXT NOT NULL CHECK (rating IN ('good','ok','bad')),
  stall_name TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX meal_dishes_record_order ON meal_dishes(record_id, sort_order);
CREATE INDEX meal_dishes_category ON meal_dishes(category_id, record_id);

INSERT INTO meal_dishes(id,record_id,category_id,dish_name,rating,sort_order)
SELECT id || '-dish-1',id,category_id,dish_name,rating,0 FROM food_records;
