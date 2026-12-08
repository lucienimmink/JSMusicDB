// Renders the social card (the preview image that Facebook, LinkedIn,
// Mastodon, Slack, Discord, X and others show when someone shares the
// website) to public/assets/social-card.jpg: `pnpm site:card`.
//
// 1200×630 is the size every one of them accepts; JPEG because not all of them
// accept WebP, and WhatsApp skips images over about 300 KB. Run it again after retaking the screenshots. It uses your
// installed Chrome or Edge, like scripts/screenshots.mjs.
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import puppeteer from 'puppeteer-core';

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

const asset = name => pathToFileURL(resolve('public/assets', name)).href;
const output = resolve('public/assets/social-card.jpg');

const html = `<!doctype html>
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
    <div class="brand"><img src="${asset('android-chrome-192x192.png')}" alt="" />JSMusicDB</div>
    <h1>Your music.<br /><span>Your server.</span><br />Everywhere.</h1>
    <p>A free, open source music player for your own collection.</p>
  </div>
  <div class="shot"><img src="${asset('screenshot-playing-dark.webp')}" alt="" /></div>
</body></html>`;

// a file, not setContent(): about:blank may not load file:// images
const folder = await mkdtemp(join(tmpdir(), 'social-card-'));
const card = join(folder, 'card.html');
await writeFile(card, html);

const browser = await puppeteer.launch({ executablePath, headless: true });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(card).href, { waitUntil: 'load' });
  await page.screenshot({ path: output, type: 'jpeg', quality: 88 });
  console.log(`Saved ${output}`);
} finally {
  await browser.close();
  await rm(folder, { recursive: true, force: true });
}
