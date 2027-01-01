// Builds what www.jsmusicdb.com serves into deploy/: `pnpm build:deploy`.
//
// - the website (site-src/) at the root, with the Cast receiver in cast/,
// - the app in app/,
// - from deploy-src/: Netlify's rules, the 404 page, and the service worker
//   that clears up the one from when the app was at the root.
//
// With --site it keeps the app that is live and only builds the website, for
// `pnpm site:deploy`.
//
// Hosting the app yourself takes none of this: `pnpm build` makes an app for
// the root of a server.
import { execFileSync } from 'node:child_process';
import { cp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import * as dotenv from 'dotenv';
import { contentSecurityPolicy } from './content-security-policy.mjs';
import { getLiveApp } from './live-app.mjs';

const { values: options } = parseArgs({
  options: { site: { type: 'boolean', default: false } },
});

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

if (options.site) {
  dotenv.config({ quiet: true });
  await getLiveApp(deploy, SITE_URL, {
    siteId: process.env.NETLIFY_SITE_ID,
    token: process.env.NETLIFY_AUTH_TOKEN,
  });
  await cp(resolve('public/.well-known'), resolve(deploy, '.well-known'), {
    recursive: true,
  });
} else {
  run(['node_modules/vite/bin/vite.js', 'build', '.', '--outDir', app], {
    APP_BASE,
  });
  // These are about a whole domain, and that is the website's now.
  for (const file of ['robots.txt', 'llm.txt', 'netlify.toml']) {
    await rm(resolve(app, file));
  }
  await rename(resolve(app, '.well-known'), resolve(deploy, '.well-known'));
}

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

// Files that never change, as their names have a content hash, are cached for a
// year. The app's icons and screenshots have none: a changed one needs a new
// name. Netlify gives the header of a rule such as /app/assets/* to a 404 too,
// so each file that is there has a rule of its own.
const rules = [];
for (const folder of ['app/assets', 'css', 'icons', 'images', 'js']) {
  const files = await readdir(resolve(deploy, folder), {
    recursive: true,
    withFileTypes: true,
  });
  for (const file of files) {
    if (!file.isFile()) continue;
    const path = relative(deploy, resolve(file.parentPath, file.name));
    rules.push(
      `/${path.split(sep).map(encodeURIComponent).join('/')}\n  Cache-Control: max-age=31536000, immutable\n`,
    );
  }
}
// What the browser blocks by this, it says in its console, and the app reports it
// to the server's telemetry. To try a stricter policy first, add it next to this
// one as Content-Security-Policy-Report-Only, which blocks nothing.
const policy = contentSecurityPolicy(
  await readFile(resolve(app, 'index.html'), 'utf8'),
);
rules.push(`/app/*\n  Content-Security-Policy: ${policy}\n`);
await writeFile(resolve(deploy, '_headers'), rules.sort().join(''));

console.log(`\nThe website and the app are in ${deploy}.`);
