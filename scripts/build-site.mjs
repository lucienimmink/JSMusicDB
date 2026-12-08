// Builds the JSMusicDB website from site-src/ into site/, ready to copy to a
// web server as-is: `pnpm site:build`.
//
// Vite processes site-src/index.html: it copies only the images and icons the
// page uses (from public/assets), minifies the stylesheet, and gives every
// file a content hash in its name, so the server can cache them forever. The
// page only has a small inline script (viewer navigation), which stays as is.
import { readFile, rm, writeFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { build } from 'vite';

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

await build({
  configFile: false,
  root,
  // relative URLs, so the site also works from a sub folder
  base: './',
  // only what the page references, not all of public/
  publicDir: false,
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
      input: resolve(root, 'index.html'),
      output: { assetFileNames },
    },
  },
});

// Vite marks the stylesheet crossorigin, which is pointless for a same-origin
// file and makes browsers refuse it when the page is opened from disk.
const html = resolve(outDir, 'index.html');
await writeFile(
  html,
  (await readFile(html, 'utf8')).replace(
    /(<link rel="stylesheet")\s+crossorigin(?:="[^"]*")?/g,
    '$1',
  ),
);

console.log(`\nThe website is in ${outDir}: copy that folder to the server.`);
