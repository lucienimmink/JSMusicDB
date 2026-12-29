// Makes the website's own images in site-src/images/ from the screenshots in
// public/assets/: `pnpm site:images`. Run it again after retaking screenshots.
// It uses your installed Chrome or Edge, like scripts/screenshots.mjs.
//
// - social-card.jpg: the preview that Facebook, LinkedIn, Mastodon, Slack,
//   Discord, X and others show when someone shares the website. 1200×630 is
//   the size all of them accept; JPEG because not all of them accept WebP, and
//   WhatsApp skips images over about 300 KB.
// - an AVIF copy of every screenshot the page shows, 30 to 50% smaller than the
//   WebP. The build offers it to browsers that can show it. Needs ffmpeg.
// - smaller copies of the hero screenshots, so phones and the small phone
//   mock-up don't download the full-size ones.
// - skin-*.webp: the top of an album page with each skin, for its card on the
//   plugins page. From the screenshots of the jsmusicdb-plugins repository next
//   to this one; without it, they stay as they are.
// - dac-*.webp: the choice for a DAC in Preferences, and its equalizer, for the
//   cards about it.
// - screenshot-plugin-*.webp: copies of screenshots of that repository.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import {
  copyFile,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import puppeteer from 'puppeteer-core';
import { GUIDES } from './site-pages.mjs';

const { values: options } = parseArgs({
  options: { chrome: { type: 'string', default: process.env.CHROME_PATH } },
});

const CHROME_CANDIDATES = [
  options.chrome,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
];
const executablePath = CHROME_CANDIDATES.find(path => path && existsSync(path));
if (!executablePath) {
  console.error('Chrome not found: pass --chrome <path> or set CHROME_PATH.');
  process.exit(1);
}

const ASSETS = resolve('public/assets');
const OUTPUT = resolve('site-src/images');

// Smaller copies: [source, width], the source in public/assets or, for those
// only the website uses, in site-src/images. The name gets -<width>.
const RESIZE = [
  ['screenshot-playing-small-art-light.webp', 960],
  ['screenshot-playing-small-art-dark.webp', 960],
  ['screenshot-playing-vu-classic-light.webp', 960],
  ['screenshot-playing-vu-classic-dark.webp', 960],
  ['screenshot-home-light.webp', 960],
  ['screenshot-home-dark.webp', 960],
  ['screenshot-browse-light.webp', 960],
  ['screenshot-browse-dark.webp', 960],
  ['screenshot-settings-equalizer-light.webp', 960],
  ['screenshot-settings-equalizer-dark.webp', 960],
  ['screenshot-dropped-light.webp', 960],
  ['screenshot-dropped-dark.webp', 960],
  ['screenshot-upload-light.webp', 960],
  ['screenshot-upload-dark.webp', 960],
  ['screenshot-plugin-lyrics-light.webp', 960],
  ['screenshot-plugin-lyrics-dark.webp', 960],
  ['screenshot-plugin-aqua-light.webp', 960],
  ['screenshot-plugin-aqua-dark.webp', 960],
  ['screenshot-plugin-material-you-light.webp', 960],
  ['screenshot-plugin-material-you-dark.webp', 960],
  ['screenshot-plugin-history-light.webp', 960],
  ['screenshot-plugin-history-dark.webp', 960],
  ['screenshot-played-from-device-light.webp', 960],
  ['screenshot-played-from-device-dark.webp', 960],
  ['screenshot-cast-receiver.webp', 960],
  ['screenshot-playing-playlist-light.webp', 960],
  ['screenshot-playing-playlist-dark.webp', 960],
  ['screenshot-playing-playlist-light-xs.webp', 325],
  ['screenshot-playing-playlist-dark-xs.webp', 325],
  ['screenshot-play-on-light-xs.webp', 325],
  ['screenshot-play-on-dark-xs.webp', 325],
  ['screenshot-playing-on-device-light-xs.webp', 325],
  ['screenshot-playing-on-device-dark-xs.webp', 325],
  ['screenshot-album-light-xs.webp', 325],
  ['screenshot-album-dark-xs.webp', 325],
];

// For the cards of the skins: what to cut out of a screenshot of the plugins
// repository. An album on a phone, down to the end of its header; System has no
// look of its own, so it shows where to choose it.
const PLUGINS = resolve('../jsmusicdb-plugins/docs/screenshots');
const SKIN_WIDTH = 824;
const SKIN_HEIGHT = 480;
const SKINS = [
  'material-you',
  'fluent',
  'aqua',
  'adwaita',
  'breeze',
  'yaru',
  'mint-y',
  'greybird',
  'menta',
  'elementary',
  'cosmic',
  'firefox',
  'thunderbird',
].map(id => [id, '-xs', { x: 0, y: 0, width: SKIN_WIDTH }]);
SKINS.push(['system', '', { x: 616, y: 150, width: 688 }]);
// the sliders on Now playing, down to the buttons
for (const id of ['material-you', 'fluent', 'breeze', 'adwaita']) {
  const cut = { x: 0, y: 1154, width: SKIN_WIDTH };
  SKINS.push([`volume-${id}`, '-xs', cut, 620]);
}

// The same from this app's own screenshots, for the cards about a DAC: its
// choice in Preferences, and the equalizer that can be used there.
const CHOICE = { x: 0, y: 906, width: SKIN_WIDTH };
const CARD_HEIGHT = 410;
const CARDS = [
  ['dac-exclusive', 'screenshot-settings-play-on', CHOICE],
  ['dac-shared', 'screenshot-settings-play-on-shared', CHOICE],
  [
    'dac-equalizer',
    'screenshot-settings-sound-on-dac',
    { x: 0, y: 1277, width: SKIN_WIDTH },
  ],
];

const run = promisify(execFile);
try {
  await run('ffmpeg', ['-version']);
} catch {
  console.error('ffmpeg not found: it makes the AVIF images.');
  process.exit(1);
}

const asset = name => pathToFileURL(join(ASSETS, name)).href;

const card = `<!doctype html>
<html><head><style>
  * { box-sizing: border-box; margin: 0; }
  body {
    width: 1200px; height: 630px; overflow: hidden;
    font-family: 'Adwaita Sans', Cantarell, 'Segoe UI', Roboto, Arial, sans-serif;
    color: #fff;
    background:
      radial-gradient(circle at 15% 20%, rgb(53 132 228 / 35%), transparent 55%),
      #222226;
    display: grid; grid-template-columns: 470px 1fr; align-items: center;
  }
  .copy { padding: 0 0 0 64px; }
  .brand { display: flex; align-items: center; gap: 18px; font-size: 40px; font-weight: 800; }
  .brand img { width: 76px; height: 76px; border-radius: 18px;
    box-shadow: 0 2px 14px 5px rgb(0 0 6 / 40%); }
  h1 { margin-top: 40px; font-size: 54px; line-height: 1.08; font-weight: 800; letter-spacing: -0.02em; }
  h1 span { color: #78aeed; }
  p { margin-top: 24px; font-size: 25px; line-height: 1.35; opacity: 0.75; }
  .shot { position: relative; height: 100%; }
  .shot img {
    position: absolute; left: 24px; top: 70px; width: 960px;
    border-radius: 12px; box-shadow: 0 2px 14px 5px rgb(0 0 6 / 40%), 0 0 0 1px rgb(255 255 255 / 10%);
  }
</style></head><body>
  <div class="copy">
    <div class="brand"><img src="${asset('icons/v2/android-chrome-192x192.png')}" alt="" />JSMusicDB</div>
    <h1>Your music.<br /><span>Your server.</span><br />Everywhere.</h1>
    <p>A free, open source music player for your own collection.</p>
  </div>
  <div class="shot"><img src="${asset('screenshot-playing-dark.webp')}" alt="" /></div>
</body></html>`;

await mkdir(OUTPUT, { recursive: true });

// before the smaller copies, which are made from them
const COPY = /^screenshot-plugin-(.+(?<!-\d+)\.webp)$/;
for (const file of existsSync(PLUGINS) ? await readdir(OUTPUT) : []) {
  const name = file.match(COPY)?.[1];
  if (name) await copyFile(join(PLUGINS, name), join(OUTPUT, file));
}

// a file, not setContent(): about:blank may not load file:// images
const folder = await mkdtemp(join(tmpdir(), 'site-images-'));
const cardFile = join(folder, 'card.html');
await writeFile(cardFile, card);

const browser = await puppeteer.launch({ executablePath, headless: true });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(cardFile).href, { waitUntil: 'load' });
  const cardPath = join(OUTPUT, 'social-card.jpg');
  await page.screenshot({ path: cardPath, type: 'jpeg', quality: 88 });
  console.log(`Saved ${cardPath}`);

  // Scaled down in a canvas. The image goes in as a data: URL, because a
  // file:// image would make the canvas unreadable.
  for (const [name, width] of RESIZE) {
    const folder = existsSync(join(ASSETS, name)) ? ASSETS : OUTPUT;
    const source = `data:image/webp;base64,${(await readFile(join(folder, name))).toString('base64')}`;
    const dataUrl = await page.evaluate(
      async (source, width) => {
        const image = new Image();
        image.src = source;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = Math.round(
          (image.naturalHeight * width) / image.naturalWidth,
        );
        const context = canvas.getContext('2d');
        context.imageSmoothingQuality = 'high';
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/webp', 0.85);
      },
      source,
      width,
    );
    const path = join(OUTPUT, name.replace(/\.webp$/, `-${width}.webp`));
    await writeFile(path, Buffer.from(dataUrl.split(',')[1], 'base64'));
    console.log(`Saved ${path}`);
  }

  for (const theme of ['light', 'dark']) {
    const cuts = [
      ...CARDS.map(([name, from, cut]) => [
        name,
        join(ASSETS, `${from}-${theme}-xs.webp`),
        cut,
        CARD_HEIGHT,
      ]),
      ...(existsSync(PLUGINS) ? SKINS : []).map(([id, size, cut, height]) => [
        `skin-${id}`,
        join(PLUGINS, `${id}-${theme}${size}.webp`),
        cut,
        height,
      ]),
    ];
    for (const [name, from, cut, height = SKIN_HEIGHT] of cuts) {
      const source = await readFile(from, 'base64');
      const dataUrl = await page.evaluate(
        async (source, { x, y, width }, toWidth, toHeight) => {
          const image = new Image();
          image.src = `data:image/webp;base64,${source}`;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = toWidth;
          canvas.height = toHeight;
          const context = canvas.getContext('2d');
          context.imageSmoothingQuality = 'high';
          const height = (width * toHeight) / toWidth;
          // prettier-ignore
          context.drawImage(image, x, y, width, height, 0, 0, toWidth, toHeight);
          return canvas.toDataURL('image/webp', 0.9);
        },
        source,
        cut,
        SKIN_WIDTH,
        height,
      );
      const path = join(OUTPUT, `${name}-${theme}.webp`);
      await writeFile(path, Buffer.from(dataUrl.split(',')[1], 'base64'));
      console.log(`Saved ${path}`);
    }
  }
} finally {
  await browser.close();
  await rm(folder, { recursive: true, force: true });
}

// AVIF, of what the pages refer to. A smaller copy is made from the full-size
// screenshot, so it isn't compressed one time more than needed.
const html = (
  await Promise.all(
    ['', ...GUIDES].map(folder =>
      readFile(resolve('site-src', folder, 'index.html'), 'utf8'),
    ),
  )
).join('');
const names = new Set(
  [...html.matchAll(/[\w./-]+\.webp/g)].map(([path]) => basename(path)),
);
const smaller = new Map(
  RESIZE.map(([name, width]) => [
    name.replace(/\.webp$/, `-${width}.webp`),
    [name, width],
  ]),
);
for (const file of await readdir(OUTPUT)) {
  if (file.endsWith('.avif')) await rm(join(OUTPUT, file));
}
const toAvif = async file => {
  const [name, width] = smaller.get(file) ?? [file, undefined];
  const source = [ASSETS, OUTPUT]
    .map(folder => join(folder, name))
    .find(path => existsSync(path));
  if (!source) throw new Error(`No ${name} to make an AVIF of`);
  const path = join(OUTPUT, file.replace(/\.webp$/, '.avif'));
  const size = width ? `${width}:-1:flags=lanczos:` : '';
  // prettier-ignore
  await run('ffmpeg', [
    '-v', 'error', '-y', '-i', source,
    // the colours as sRGB, and full colour detail: 4:2:0 blurs coloured text
    '-vf', `scale=${size}out_color_matrix=bt709:out_range=full,format=yuv444p`,
    '-colorspace', 'bt709', '-color_primaries', 'bt709',
    '-color_trc', 'iec61966-2-1', '-color_range', 'pc',
    '-c:v', 'libaom-av1', '-still-picture', '1',
    '-crf', '28', '-b:v', '0', '-cpu-used', '4', path,
  ]);
  console.log(`Saved ${path}`);
};
const queue = [...names];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (queue.length) await toAvif(queue.shift());
  }),
);
