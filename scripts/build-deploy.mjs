// Builds what www.jsmusicdb.com serves into deploy/: `pnpm build:deploy`.
//
// - the website (site-src/) at the root, with the Cast receiver in cast/,
// - the app in app/,
// - from deploy-src/: Netlify's rules, the 404 page, and the service worker
//   that clears up the one from when the app was at the root.
//
// Hosting the app yourself takes none of this: `pnpm build` makes an app for
// the root of a server.
import { execFileSync } from 'node:child_process';
import { cp, readdir, rename, rm } from 'node:fs/promises';
import { resolve } from 'node:path';

const APP_BASE = '/app/';
const SITE_URL = 'https://www.jsmusicdb.com/';

const deploy = resolve('deploy');
const app = resolve(deploy, 'app');

const run = (args, env) =>
  execFileSync(process.execPath, args, {
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });

await rm(deploy, { recursive: true, force: true });

run(['node_modules/vite/bin/vite.js', 'build', '.', '--outDir', app], {
  APP_BASE,
});
// These are about a whole domain, and that is the website's now.
for (const file of ['robots.txt', 'llm.txt', 'netlify.toml']) {
  await rm(resolve(app, file));
}
await rename(resolve(app, '.well-known'), resolve(deploy, '.well-known'));

run(['scripts/build-site.mjs'], { SITE_URL });

// The website goes next to the app: nothing of one may replace the other's.
const taken = new Set(await readdir(deploy));
for (const from of [resolve('site'), resolve('deploy-src')]) {
  for (const name of await readdir(from)) {
    if (taken.has(name)) throw new Error(`${name} is in deploy/ twice`);
    taken.add(name);
    await cp(resolve(from, name), resolve(deploy, name), { recursive: true });
  }
}

console.log(`\nThe website and the app are in ${deploy}.`);
