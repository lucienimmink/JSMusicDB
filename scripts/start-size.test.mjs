import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { startSize, startSizeReport } from './start-size.mjs';

/** Text that gzip makes about `kb` KB of. */
const text = kb => randomBytes(kb * 1024).toString('latin1');
const chunk = (kb, more) => ({ code: text(kb), imports: [], ...more });

describe('start size', () => {
  it('counts what loads at once, each file one time', () => {
    const shared = chunk(20, { imports: ['entry.js'] });
    const styles = { source: text(10) };
    const entry = chunk(10, {
      isEntry: true,
      imports: ['shared.js', 'outside'],
      viteMetadata: { importedCss: new Set(['index.css']) },
    });
    const start = { 'entry.js': entry, 'shared.js': shared };
    const size = startSize({ ...start, 'index.css': styles });
    expect(size).toBeGreaterThan(startSize(start));
    // a page that loads later
    const all = { ...start, 'index.css': styles, 'later.js': chunk(50) };
    expect(startSize(all)).toBe(size);
  });

  it.each([
    [73.8, undefined, /^The app starts with 73\.8 KB .*\(gzipped\)$/],
    [80, undefined, /\(gzipped\)$/],
    [80.1, 'warning', /^WARNING: .*more than 80 KB$/],
    [90.1, 'alert', /^ALERT: .*more than 90 KB$/],
    [100.1, 'failure', /^The app .*more than 100 KB$/],
  ])('says what %d KB is', (size, level, message) => {
    const report = startSizeReport(size);
    expect(report.level).toBe(level);
    expect(report.message).toMatch(message);
  });

  it('shows on the run on GitHub', () => {
    expect(startSizeReport(85, true).message).toMatch(/^::warning /);
    expect(startSizeReport(95, true).message).toMatch(/^::error /);
  });
});
