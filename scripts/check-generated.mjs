import { execSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Regenerates the API client and fails if that changes anything on disk, so a
// stale or hand-edited generated folder is caught whether or not it is committed.
const generatedDir = 'src/api/node-mp3stream/generated';

const snapshot = () =>
  new Map(
    readdirSync(generatedDir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => {
        const path = join(entry.parentPath, entry.name);
        return [path, readFileSync(path, 'utf8')];
      }),
  );

const before = snapshot();
execSync('pnpm run spec:generate', { stdio: 'inherit' });
const after = snapshot();

const changed = [...new Set([...before.keys(), ...after.keys()])].filter(
  (path) => before.get(path) !== after.get(path),
);

if (changed.length > 0) {
  console.error(
    `Generated API client is out of date. Run \`pnpm run spec:generate\`.\nChanged: ${changed.join(', ')}`,
  );
  process.exit(1);
}

console.log('Generated API client is up to date.');
