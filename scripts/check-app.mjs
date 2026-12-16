import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parse } from "jsonc-parser";

function readConfig(file) {
  const errors = [];
  const data = parse(readFileSync(join("uniapp", file), "utf8"), errors, {
    allowTrailingComma: true,
  });
  assert.deepEqual(errors, [], `Invalid ${file}`);
  return data;
}

const output = process.argv[2] || "dist/build/app";
const read = (file) => readFileSync(join(output, file), "utf8");
const manifest = JSON.parse(read("manifest.json"));
assert.equal(manifest.plus["uni-app"].vueVersion, "3");
const source = readConfig("manifest.json");
assert.ok(source.appid, "Missing AppID");
assert.equal(manifest.id, source.appid);
assert.equal(manifest.version.name, source.versionName);
assert.equal(String(manifest.version.code), String(source.versionCode));

// A wrong platform target can exit successfully with only the view assets.
for (const file of [
  manifest.launch_path,
  "app-service.js",
  "app-config-service.js",
  "app.css",
  "uni-app-view.umd.js",
]) {
  assert.ok(statSync(join(output, file)).size > 0, `Empty App file: ${file}`);
}

const config = read("app-config-service.js");
const service = read("app-service.js");
const { pages } = readConfig("pages.json");
for (const { path } of pages) {
  assert.ok(config.includes(path) && service.includes(path), `Missing page: ${path}`);
}

// Icon paths are relative to the HBuilderX project, outside the runtime bundle.
function checkIcons(icons) {
  for (const value of Object.values(icons)) {
    if (typeof value === "string") {
      assert.ok(statSync(join("uniapp", value)).size > 0, `Empty icon: ${value}`);
    } else {
      checkIcons(value);
    }
  }
}
const icons = source["app-plus"].distribute.icons;
checkIcons(icons.android);
checkIcons(icons.ios);
console.log(`Verified ${manifest.id} v${manifest.version.name}, ${pages.length} pages and native icons.`);
