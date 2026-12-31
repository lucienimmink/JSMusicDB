// Leaves the older versions out of the changelog that is in the app: it comes
// along with every update, and all of it is on GitHub.
import { readFile } from 'node:fs/promises';

/** How many versions "What's new" has. */
const VERSIONS = 25;

const REFERENCE = /^\[([^\]]+)\]: /;

/** The changelog up to its `count` newest versions, with their links. */
export const recentVersions = (changelog, count = VERSIONS) => {
  const lines = changelog.split(/\r?\n/);
  const isVersion = line => line.startsWith('## ');
  const starts = lines.flatMap((line, i) => (isVersion(line) ? [i] : []));
  // what is not released yet is no version
  const first = lines[starts[0]]?.startsWith('## [Unreleased]') ? 1 : 0;
  const end = starts[first + count];
  if (end === undefined) return changelog;
  const kept = lines.slice(0, end);
  const text = kept.join('\n');
  const references = lines.slice(end).filter(line => {
    const [, name] = REFERENCE.exec(line) ?? [];
    return name && text.includes(`[${name}]`);
  });
  return [...kept, ...references, ''].join('\n');
};

/** The Vite plugin: for `import changelog from '…/CHANGELOG.md?raw'`. */
export const recentChangelog = () => ({
  name: 'recent-changelog',
  enforce: 'pre',
  async load(id) {
    if (!id.endsWith('/docs/CHANGELOG.md?raw')) return undefined;
    const file = id.slice(0, -'?raw'.length);
    this.addWatchFile(file);
    const text = recentVersions(await readFile(file, 'utf8'));
    return `export default ${JSON.stringify(text)};`;
  },
});
