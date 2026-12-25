// Builds the JSMusicDB website from site-src/ into site/, ready to copy to a
// web server as-is: `pnpm site:build`.
//
// Vite processes site-src/index.html: it copies only the images and icons the
// page uses (from public/assets), minifies the stylesheet, and gives every
// file a content hash in its name, so the server can cache them forever. The
// page only has a small inline script (viewer navigation), which stays as is.
import { existsSync } from 'node:fs';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve } from 'node:path';
import { avifSources } from './avif-sources.mjs';
import { completeGuide, GUIDES } from './site-pages.mjs';
import { build, loadEnv } from 'vite';

// Where the website is published, from SITE_URL in .env (or .env.local, or the
// environment, which wins): used for the canonical URL, the social card, the
// structured data, robots.txt and sitemap.xml. It has no VITE_ prefix, so it
// never ends up in the app's JavaScript.
const env = loadEnv('production', process.cwd(), 'SITE_');
if (!env.SITE_URL) {
  console.error(
    'SITE_URL is not set: add it to .env, for example SITE_URL=https://www.example.com/',
  );
  process.exit(1);
}
const SITE_URL = new URL(env.SITE_URL).href;

const root = resolve('site-src');
const outDir = resolve('site');

const IMAGE = new Set(['.webp', '.jpg', '.jpeg', '.avif']);
const ICON = new Set(['.png', '.ico', '.svg']);

// css/, images/ and icons/ keep the output easy to find your way around in
const assetFileNames = ({ names }) => {
  const extension = extname(names?.[0] ?? '').toLowerCase();
  if (extension === '.css') return 'css/site-[hash][extname]';
  if (IMAGE.has(extension)) return 'images/[name]-[hash][extname]';
  if (ICON.has(extension)) return 'icons/[name]-[hash][extname]';
  return 'assets/[name]-[hash][extname]';
};

await rm(outDir, { recursive: true, force: true });

const home = await readFile(resolve(root, 'index.html'), 'utf8');

await build({
  configFile: false,
  root,
  // relative URLs, so the site also works from a sub folder
  base: './',
  // only what the page references, not all of public/
  publicDir: false,
  plugins: [
    {
      name: 'avif-sources',
      transformIndexHtml: {
        order: 'pre',
        handler: (html, { path: address }) => {
          const folder = address.split('/').at(-2);
          const guide = GUIDES.includes(folder);
          const page = avifSources(
            guide ? completeGuide(html, home, folder) : html,
            guide ? '../images/' : './images/',
          );
          // Vite leaves a path it can't find as it is: a broken image
          for (const [path] of page.matchAll(/\/images\/[\w.-]+\.avif/g)) {
            if (!existsSync(resolve(root, `.${path}`))) {
              throw new Error(`No ${path}: run pnpm site:images`);
            }
          }
          return page;
        },
      },
    },
  ],
  logLevel: 'info',
  build: {
    outDir,
    emptyOutDir: true,
    // keep icons as files instead of inlining them into the HTML or CSS
    assetsInlineLimit: 0,
    // the stylesheet uses current CSS (nesting, light-dark(), :has()); keep it
    cssTarget: 'esnext',
    target: 'esnext',
    modulePreload: false,
    rollupOptions: {
      input: {
        index: resolve(root, 'index.html'),
        ...Object.fromEntries(
          GUIDES.map(name => [name, resolve(root, name, 'index.html')]),
        ),
        // the Cast receiver: what a Cast device shows while music plays on it
        cast: resolve(root, 'cast/index.html'),
      },
      output: {
        assetFileNames,
        entryFileNames: 'js/[name]-[hash].js',
        chunkFileNames: 'js/[name]-[hash].js',
      },
    },
  },
});

// Vite marks the stylesheet crossorigin, which is pointless for a same-origin
// file and makes browsers refuse it when the page is opened from disk.
const sameOrigin = text =>
  text.replace(/(<link rel="stylesheet")\s+crossorigin(?:="[^"]*")?/g, '$1');
const receiver = resolve(outDir, 'cast', 'index.html');
await writeFile(receiver, sameOrigin(await readFile(receiver, 'utf8')));

const { version } = JSON.parse(await readFile('package.json', 'utf8'));
/** The addresses of the pages, for the sitemap. */
const addresses = [];
for (const folder of ['', ...GUIDES]) {
  const address = new URL(folder && `${folder}/`, SITE_URL).href;
  addresses.push(address);
  const file = resolve(outDir, folder, 'index.html');
  let page = sameOrigin(await readFile(file, 'utf8'));
  // Social cards and search engines need absolute URLs: Vite gives the social
  // card a relative one (./images/social-card-<hash>.jpg).
  page = page.replace(
    /(<meta (?:property="og:image"|name="twitter:image") content=")([^"]+)"/g,
    (_, start, path) => `${start}${new URL(path, address).href}"`,
  );
  const socialCard = page.match(
    /<meta property="og:image" content="([^"]+)"/,
  )?.[1];
  if (!socialCard) throw new Error(`No og:image in the built ${file}`);
  page = page
    .replaceAll('__SITE_URL__', SITE_URL)
    .replaceAll('__SOCIAL_CARD__', socialCard)
    .replaceAll('__VERSION__', version);
  if (/__[A-Z_]+__/.test(page))
    throw new Error(`A placeholder in ${file} was not filled in`);
  // a link to another page of the site must have one
  for (const [, link] of page.matchAll(/<a\b[^>]*\shref="([^":#]+)[#"]/g)) {
    const target = resolve(dirname(file), link, 'index.html');
    if (!existsSync(target)) throw new Error(`${file} links to ${link}`);
  }
  await writeFile(file, page);
}

// For search engines: crawl everything, and where the sitemap is.
await writeFile(
  resolve(outDir, 'robots.txt'),
  `User-agent: *\nAllow: /\n\nSitemap: ${new URL('sitemap.xml', SITE_URL).href}\n`,
);
await writeFile(
  resolve(outDir, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${addresses.map(address => `  <url><loc>${address}</loc></url>`).join('\n')}
</urlset>
`,
);

console.log(`\nThe website is in ${outDir}: copy that folder to the server.`);
