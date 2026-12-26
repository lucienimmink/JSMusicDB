// Gets the app as www.jsmusicdb.com serves it now, for `pnpm site:deploy`: a
// deploy replaces everything, and a new build of the app would be an update
// for everyone, as it has another build time.
import { createHash } from 'node:crypto';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';

const API = 'https://api.netlify.com/api/v1';
/** So many downloads at the same time. */
const AT_ONCE = 12;

/** The paths the service worker of the app caches, from its own list. */
export const precached = worker =>
  [...worker.matchAll(/\burl:\s*(["'`])(.+?)\1|"url":\s*"(.+?)"/g)].map(
    ([, , path, quoted]) => path ?? quoted,
  );

/** Writes the live app into `folder`, or throws when a file is not right. */
export async function getLiveApp(folder, siteUrl, { siteId, token }) {
  if (!siteId || !token) {
    throw new Error('NETLIFY_SITE_ID and NETLIFY_AUTH_TOKEN are not in .env');
  }
  const response = await fetch(`${API}/sites/${siteId}/files`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new Error(`Netlify gave no list of files: ${response.status}`);
  }
  const files = (await response.json()).filter(({ path }) =>
    path.startsWith('/app/'),
  );

  const get = async ({ path, sha }) => {
    const url = new URL(
      path.split('/').map(encodeURIComponent).join('/'),
      siteUrl,
    );
    const answer = await fetch(url);
    if (!answer.ok) throw new Error(`${url}: ${answer.status}`);
    const body = Buffer.from(await answer.arrayBuffer());
    if (createHash('sha1').update(body).digest('hex') !== sha) {
      throw new Error(`${url} is not the file that was deployed`);
    }
    return [path.toLowerCase(), body];
  };
  const queue = [...files];
  const got = new Map();
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let file; (file = queue.shift());) got.set(...(await get(file)));
    }),
  );

  // Netlify lists every name in lower case, and serves it so too. The real
  // ones: of what the app caches, the source maps of that, and public/.
  const worker = got.get('/app/sw.js');
  const cached = worker ? precached(worker.toString()) : [];
  const own = await readdir('public', { recursive: true });
  const names = new Map(
    [...cached, ...cached.map(path => `${path}.map`), ...own].map(path => {
      const name = `/app/${path.split(sep).join('/')}`;
      return [name.toLowerCase(), name];
    }),
  );

  // a list that is not whole would take files from the app
  const missing = ['index.html', ...cached].filter(
    path => !got.has(`/app/${path}`.toLowerCase()),
  );
  if (!cached.length || missing.length) {
    throw new Error(
      `The live app is not whole: no ${missing.join(', ') || 'service worker'}`,
    );
  }

  for (const [path, body] of got) {
    const target = resolve(folder, `.${names.get(path) ?? path}`);
    if (!target.startsWith(resolve(folder) + sep)) throw new Error(path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, body);
  }
  console.log(`Kept the app that is live: ${got.size} files.`);
}
