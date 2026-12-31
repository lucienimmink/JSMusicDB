import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { recentVersions } from './recent-changelog.mjs';

const changelog = `# Changelog

## [Unreleased]

- Soon

## [3.0] - 2026-01-03

- As in [1.0]

## [2.0] - 2026-01-02

- Two

## [1.0] - 2026-01-01

- One

[Unreleased]: https://x/3...HEAD
[3.0]: https://x/3
[2.0]: https://x/2
[1.0]: https://x/1
`;

describe('the changelog in the app', () => {
  it('has the newest versions, and the links they use', () => {
    const recent = recentVersions(changelog, 1);
    expect(recent).toContain('- Soon');
    expect(recent).toContain('- As in');
    expect(recent).not.toContain('- Two');
    expect(recent.match(/^\[.+\]: .*/gm)).toEqual([
      '[Unreleased]: https://x/3...HEAD',
      '[3.0]: https://x/3',
      '[1.0]: https://x/1',
    ]);
  });

  it('is whole when there are no more', () => {
    expect(recentVersions(changelog, 3)).toBe(changelog);
  });

  it('finds the versions of the real one', () => {
    const all = readFileSync('docs/CHANGELOG.md', 'utf8');
    const recent = recentVersions(all);
    expect(recent.match(/^## \[?\d/gm)).toHaveLength(25);
    expect(recent.length).toBeLessThan(all.length / 2);
  });
});
