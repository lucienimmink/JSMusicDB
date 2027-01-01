// Says how much the app downloads to start, and stops the build when that is
// too much: it grows a little with every version, which nobody sees otherwise.
import process from 'node:process';
import { gzipSync } from 'node:zlib';

/** Above these the build warns, alerts and fails, in KB of 1024 bytes. */
export const LIMITS = { warning: 80, alert: 90, failure: 100 };

/** The code and styles of the entry and all it imports at once, gzipped, in KB. */
export const startSize = bundle => {
  const files = new Set();
  const add = name => {
    const chunk = bundle[name];
    if (!chunk || files.has(name)) return;
    files.add(name);
    chunk.imports?.forEach(add);
    chunk.viteMetadata?.importedCss.forEach(add);
  };
  for (const [name, { isEntry }] of Object.entries(bundle)) {
    if (isEntry) add(name);
  }
  const bytes = [...files].reduce(
    (sum, name) =>
      sum + gzipSync(bundle[name].code ?? bundle[name].source).length,
    0,
  );
  return bytes / 1024;
};

/** What the build says about it; on GitHub a warning or alert shows on the run. */
export const startSizeReport = (size, onGitHub = false) => {
  const text = `The app starts with ${size.toFixed(1)} KB of code and styles (gzipped)`;
  const level = ['failure', 'alert', 'warning'].find(
    name => size > LIMITS[name],
  );
  if (!level) return { level, message: text };
  const message = `${text}: more than ${LIMITS[level]} KB`;
  if (level === 'failure') return { level, message };
  const command = level === 'alert' ? 'error' : 'warning';
  return {
    level,
    message: onGitHub
      ? `::${command} title=Start size::${message}`
      : `${level.toUpperCase()}: ${message}`,
  };
};

/** The Vite plugin. */
export const reportStartSize = () => ({
  name: 'start-size',
  apply: 'build',
  writeBundle(_, bundle) {
    const { level, message } = startSizeReport(
      startSize(bundle),
      !!process.env.GITHUB_ACTIONS,
    );
    if (level === 'failure') this.error(message);
    // at the start of a line, or GitHub does not see it
    console.log(`\n${message}`);
  },
});
