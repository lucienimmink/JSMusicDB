import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy } from './content-security-policy.mjs';

const hash = script =>
  `'sha256-${createHash('sha256').update(script).digest('base64')}'`;
const hashes = html =>
  contentSecurityPolicy(html).match(/'sha256-[^']+'/g) ?? [];

describe('contentSecurityPolicy', () => {
  it("allows the page's own inline scripts by their hash", () => {
    expect(hashes('<script>one()</script><script>two()</script>')).toEqual([
      hash('one()'),
      hash('two()'),
    ]);
  });

  it('reads the tags as a browser does', () => {
    expect(
      hashes(
        '<SCRIPT>one()</SCRIPT ><script type="module">two()</script\n foo>',
      ),
    ).toEqual([hash('one()'), hash('two()')]);
  });

  it('leaves out scripts that are files', () => {
    expect(hashes('<script type="module" src="/app.js"></script>')).toEqual([]);
  });
});
