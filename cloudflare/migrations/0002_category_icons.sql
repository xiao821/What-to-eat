-- Optional icon choice: existing categories retain name-based fallback.
ALTER TABLE categories ADD COLUMN icon_key TEXT;
