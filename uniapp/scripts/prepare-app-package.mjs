import { cp, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.join(project, 'dist/build/app');
const target = path.resolve(project, '../hbuilder-app');
const manifest = JSON.parse(await readFile(path.join(source, 'manifest.json'), 'utf8'));
await stat(path.join(source, 'app-service.js'));

// Keep the packaging project outside the CLI source project. HBuilderX then
// handles its compiled HTML5+ resources without invoking the default H5 build.
// Rebuild only generated files; preserve HBuilderX's downloaded APK directory.
const icons = manifest.plus?.distribute?.icons || {};
const iconPaths = (value) => typeof value === 'string' ? [value]
  : Object.values(value || {}).flatMap(iconPaths);
const copies = [];
for (const relative of new Set(iconPaths(icons))) {
  const input = path.resolve(project, relative);
  const output = path.resolve(target, relative);
  if (!input.startsWith(project + path.sep) || !output.startsWith(target + path.sep)) {
    throw new Error(`Unsupported icon path: ${relative}`);
  }
  try {
    await stat(input);
  } catch {
    throw new Error(`Missing launcher icon ${relative}. Generate the icons in HBuilderX before packaging.`);
  }
  copies.push({ input, output });
}
await mkdir(target, { recursive: true });
await cp(source, target, { recursive: true });
const packageManifestPath = path.join(target, 'manifest.json');
const packageManifest = JSON.parse(await readFile(packageManifestPath, 'utf8'));
packageManifest.name = '吃了没';
await writeFile(packageManifestPath, JSON.stringify(packageManifest, null, 2) + '\n');
for (const { input, output } of copies) {
  await mkdir(path.dirname(output), { recursive: true });
  await cp(input, output);
}
console.log(`HBuilderX packaging project: ${target}`);
console.log(`AppID: ${manifest.id}; ${manifest.version.name}`);
console.log('Import this directory as a separate project, then use App cloud packaging.');
