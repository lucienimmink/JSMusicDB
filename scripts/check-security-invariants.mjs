import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const forbidden = [
  '?jwt=',
  '&jwt=',
  '?refreshToken=',
  '&refreshToken=',
  'X-Cred',
  'new EventSource',
];
const sourceRoots = ['src'];

const files = [];
const visit = path => {
  for (const entry of readdirSync(path)) {
    const fullPath = join(path, entry);
    if (statSync(fullPath).isDirectory()) visit(fullPath);
    else if (/\.(ts|tsx|js|mjs)$/.test(entry) && !fullPath.includes('generated')) files.push(fullPath);
  }
};

for (const root of sourceRoots) visit(root);

const violations = [];
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  for (const pattern of forbidden) {
    if (text.includes(pattern)) violations.push(`${file}: ${pattern}`);
  }
}

if (violations.length > 0) {
  console.error(`Security invariant violations:\n${violations.join('\n')}`);
  process.exit(1);
}
