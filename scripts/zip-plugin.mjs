/**
 * Zips a plugin folder for uploading to node-mp3stream:
 *
 *   pnpm plugin:zip examples/plugins/starter
 *
 * writes dist-plugins/starter-1.0.0.zip, with plugin.json at its root.
 */
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { zip } from 'zip-a-folder';

const folder = process.argv[2];
if (!folder) {
  console.error('Usage: pnpm plugin:zip <plugin folder>');
  process.exit(1);
}

const manifest = JSON.parse(
  await readFile(path.join(folder, 'plugin.json'), 'utf8'),
);
for (const key of [
  'id',
  'name',
  'version',
  'description',
  'jsmusicdb',
  'entry',
]) {
  if (typeof manifest[key] !== 'string' || !manifest[key]) {
    console.error(`plugin.json: ${key} is missing`);
    process.exit(1);
  }
}

await mkdir('dist-plugins', { recursive: true });
const target = path.join(
  'dist-plugins',
  `${manifest.id}-${manifest.version}.zip`,
);
await zip(folder, target);
console.log(`Wrote ${target}`);
