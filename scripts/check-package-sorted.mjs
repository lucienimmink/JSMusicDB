// Checks that every object in package.json has its keys in alphabetical
// order, at every level. Arrays keep their order: it matters for commands
// such as the lint-staged steps. Pass --fix to sort the file in place.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = resolve('package.json');
const fix = process.argv.includes('--fix');

const byCodePoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

const sorted = value => {
  if (Array.isArray(value)) return value.map(sorted);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort(byCodePoint)
      .map(key => [key, sorted(value[key])]),
  );
};

const unsortedPaths = (value, path = []) => {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) =>
      unsortedPaths(item, [...path, index]),
    );
  }
  if (value === null || typeof value !== 'object') return [];
  const keys = Object.keys(value);
  const own = keys.join() === [...keys].sort(byCodePoint).join() ? [] : [path];
  return [
    ...own,
    ...keys.flatMap(key => unsortedPaths(value[key], [...path, key])),
  ];
};

const json = JSON.parse(readFileSync(file, 'utf8'));
const problems = unsortedPaths(json);

if (problems.length === 0) process.exit(0);

if (fix) {
  writeFileSync(file, `${JSON.stringify(sorted(json), null, 2)}\n`);
  console.log('package.json: keys sorted.');
  process.exit(0);
}

for (const path of problems) {
  const where = path.length ? path.join('.') : '(top level)';
  console.error(
    `package.json: keys of ${where} are not in alphabetical order.`,
  );
}
console.error('Run "pnpm format:package" to sort them.');
process.exit(1);
