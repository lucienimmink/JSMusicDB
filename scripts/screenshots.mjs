import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import puppeteer from 'puppeteer-core';

const { values: options } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:5173' },
    album: { type: 'string' },
    login: { type: 'boolean', default: false },
    only: { type: 'string' },
    chrome: { type: 'string', default: process.env.CHROME_PATH },
  },
});

const PROFILE = resolve('.screenshots-profile');
const OUTPUT = resolve('public/assets');

const VIEWPORTS = {
  wide: { width: 1920, height: 1040, suffix: '' },
  narrow: { width: 651, height: 951, suffix: '-xs' },
};

const SHOTS = [
  { id: 1, route: '/', theme: 'light', sizes: ['wide', 'narrow'] },
  { id: 2, route: 'album', theme: 'dark', sizes: ['wide', 'narrow'] },
  {
    id: 3,
    route: '/playing',
    theme: 'light',
    settings: { classicVis: false },
    settle: 3000,
    sizes: ['wide', 'narrow'],
  },
  { id: 4, route: '/letter/D', theme: 'light', sizes: ['wide', 'narrow'] },
  { id: 5, route: '/albums', theme: 'light', sizes: ['wide', 'narrow'] },
  {
    id: 6,
    route: '/playlists/loved',
    theme: 'light',
    sizes: ['wide', 'narrow'],
  },
  {
    id: 7,
    route: '/playing',
    theme: 'dark',
    settings: { classicVis: true },
    settle: 3000,
    sizes: ['wide'],
  },
  {
    id: 8,
    route: 'album',
    theme: 'dark',
    scroll: 600,
    sizes: ['wide'],
  },
  {
    id: 9,
    route: 'album',
    theme: 'light',
    settings: { showNowPlayingInAlbumOverlay: true },
    openAlbumArt: true,
    sizes: ['wide', 'narrow'],
  },
  {
    id: 10,
    route: 'album',
    theme: 'dark',
    settings: { showNowPlayingInAlbumOverlay: true },
    openAlbumArt: true,
    sizes: ['wide', 'narrow'],
  },
  {
    id: 11,
    route: '/settings',
    theme: 'light',
    fakeUpdate: true,
    sizes: ['wide', 'narrow'],
  },
];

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

try {
  await fetch(options.url);
} catch {
  console.error(`${options.url} is not reachable: start the app first.`);
  process.exit(1);
}

const sleep = ms => new Promise(done => setTimeout(done, ms));

const started = Date.now();
const log = message => {
  const elapsed = ((Date.now() - started) / 1000).toFixed(1).padStart(6);
  console.log(`[${elapsed}s] ${message}`);
};

const launch = headless =>
  puppeteer.launch({
    executablePath,
    headless,
    userDataDir: PROFILE,
    defaultViewport: headless ? null : undefined,
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
  });

if (options.login) {
  const browser = await launch(false);
  const [page] = await browser.pages();
  await page.goto(options.url);
  console.log(
    'Log in to your music server and Last.fm, then close the browser window.',
  );
  const chrome = browser.process();
  if (chrome && chrome.exitCode === null) {
    await new Promise(done => chrome.once('exit', done));
  }
  console.log('Login saved.');
  process.exit(0);
}

log(`Launching ${executablePath}`);
const browser = await launch(true);
const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 1040 });

const waitForApp = async () => {
  await page.waitForFunction(
    () => {
      const root = document.querySelector('lit-musicdb')?.shadowRoot;
      return (
        root &&
        !root.querySelector('.loading-wrapper') &&
        root.querySelector('side-nav, mp3stream-login, lastfm-login')
      );
    },
    { timeout: 60000 },
  );
};

const assertLoggedIn = async () => {
  const needsLogin = await page.evaluate(() => {
    const root = document.querySelector('lit-musicdb')?.shadowRoot;
    return !!root?.querySelector('mp3stream-login, lastfm-login');
  });
  if (needsLogin) {
    console.error('Not logged in: run "pnpm screenshots --login" first.');
    await browser.close();
    process.exit(1);
  }
};

const navigate = async path => {
  await page.evaluate(path => {
    history.pushState({ path }, '', path);
    dispatchEvent(new PopStateEvent('popstate', { state: { path } }));
  }, path);
  const idle = await page
    .waitForNetworkIdle({ idleTime: 500, timeout: 8000, concurrency: 2 })
    .then(() => true)
    .catch(() => false);
  if (!idle) log(`  ${path}: network still busy after 8s, continuing`);
};

const setSetting = (setting, value) =>
  page.evaluate(
    (setting, value) =>
      document.querySelector('lit-musicdb').settings.set(setting, value),
    setting,
    value,
  );

const readSettings = () =>
  page.evaluate(
    () =>
      new Promise(done => {
        const request = indexedDB.open('keyval-store');
        request.onsuccess = () => {
          const get = request.result
            .transaction('keyval')
            .objectStore('keyval')
            .get('settings');
          get.onsuccess = () => done(get.result ?? {});
          get.onerror = () => done({});
        };
        request.onerror = () => done({});
      }),
  );

const audioState = () =>
  page.evaluate(() => {
    const player = document
      .querySelector('lit-musicdb')
      ?.shadowRoot?.querySelector('lit-player');
    const audio = player?.shadowRoot?.querySelector('audio');
    if (!audio) return { found: false, player: !!player };
    return {
      found: true,
      paused: audio.paused,
      time: audio.currentTime,
      readyState: audio.readyState,
      networkState: audio.networkState,
      error: audio.error?.message || audio.error?.code || null,
      src: audio.currentSrc.split('?')[0],
    };
  });

const describe = state =>
  state.found
    ? `${state.paused ? 'paused' : 'playing'} at ${state.time.toFixed(1)}s, readyState ${state.readyState}, networkState ${state.networkState}${state.error ? `, error ${state.error}` : ''}`
    : state.player
      ? 'player shown, no audio element yet'
      : 'no player yet';

// Announces an app update as if a new version were installed while music
// plays, so the settings banner and menu badges show.
const setUpdateAvailable = available =>
  page.evaluate(available => {
    const app = document.querySelector('lit-musicdb');
    app.updates.setAvailable(available ? () => {} : undefined);
  }, available);

const openAlbumArt = async () => {
  const art = await page.waitForSelector('>>> [data-testid="album-art"]', {
    timeout: 10000,
  });
  await sleep(500);
  await art.evaluate(element => element.click());
  await page.waitForSelector('>>> album-details >>> dialog[open]', {
    timeout: 10000,
  });
  await page
    .waitForSelector('>>> dialog[open] .now-playing', { timeout: 10000 })
    .catch(() => log('  no now-playing bar in the album art view'));
};

let album = options.album;

const pickAlbum = async () => {
  if (album) return;
  log('No --album given, picking the first recently added album');
  const link = await page
    .waitForSelector('>>> app-link[href*="/album/"]', { timeout: 30000 })
    .catch(() => null);
  if (!link) {
    throw new Error(
      'No album found on the home page: pass one with --album <path>',
    );
  }
  album = decodeURI(
    await link.evaluate(element => element.getAttribute('href')),
  );
  log(`  using ${album}`);
};

const startPlayback = async () => {
  const current = await audioState();
  if (current.found && !current.paused && current.time > 1) {
    log('Playback already running');
    return;
  }
  log(`Opening ${album}`);
  await navigate(album);
  log('Waiting for the album tracks');
  const firstTrack = await page
    .waitForSelector('>>> track-in-list', { timeout: 30000 })
    .catch(() => null);
  if (!firstTrack) {
    throw new Error(
      `No tracks on ${album}: check the --album path (copy it from the address bar)`,
    );
  }
  const tracks = await page.$$('>>> track-in-list');
  log(`  found ${tracks.length} tracks`);
  const button = await page.waitForSelector('>>> [data-testid="play-album"]', {
    timeout: 10000,
  });
  await button.evaluate(element => element.click());
  log('Clicked "Play album", waiting for audio to start');
  const deadline = Date.now() + 45000;
  let lastReport = 0;
  for (;;) {
    const state = await audioState();
    if (state.found && !state.paused && state.time > 3) break;
    if (state.error) throw new Error(`Audio failed: ${describe(state)}`);
    if (Date.now() > deadline) {
      throw new Error(`Audio did not start within 45s (${describe(state)})`);
    }
    if (Date.now() - lastReport > 5000) {
      log(`  audio: ${describe(state)}`);
      if (state.src) log(`  source: ${state.src}`);
      lastReport = Date.now();
    }
    await sleep(500);
  }
  log('Playback running');
};

const wanted = options.only?.split(',').map(Number);
const shots = SHOTS.filter(({ id }) => !wanted || wanted.includes(id));

log(`Loading ${options.url}`);
await page.goto(options.url, { waitUntil: 'domcontentloaded' });
log('Waiting for the music library to load');
try {
  await waitForApp();
} catch {
  log('The app did not finish loading within 60s');
  await browser.close();
  process.exit(1);
}
await assertLoggedIn();
log('App ready and logged in');

const original = await readSettings();
const touched = new Set(['theme']);

const total = shots.reduce((sum, shot) => sum + shot.sizes.length, 0);
let count = 0;

try {
  await pickAlbum();
  await startPlayback();
  for (const shot of shots) {
    for (const size of shot.sizes) {
      const viewport = VIEWPORTS[size];
      count++;
      const route = shot.route === 'album' ? album : shot.route;
      log(
        `[${count}/${total}] screenshot-${shot.id}${viewport.suffix}: ${route}, ${shot.theme}, ${viewport.width}x${viewport.height}`,
      );
      await page.setViewport({
        width: viewport.width,
        height: viewport.height,
      });
      await setSetting('theme', shot.theme);
      for (const [setting, value] of Object.entries(shot.settings ?? {})) {
        touched.add(setting);
        await setSetting(setting, value);
      }
      await navigate('/');
      await navigate(route);
      if (shot.scroll) {
        await page.evaluate(y => window.scrollTo(0, y), shot.scroll);
      }
      if (shot.openAlbumArt) await openAlbumArt();
      if (shot.fakeUpdate) await setUpdateAvailable(true);
      await sleep(shot.settle ?? 1500);
      const file = resolve(
        OUTPUT,
        `screenshot-${shot.id}${viewport.suffix}.webp`,
      );
      await page.screenshot({ path: file, type: 'webp', quality: 85 });
      log(`  saved ${file}`);
      if (shot.openAlbumArt) await page.keyboard.press('Escape');
      if (shot.fakeUpdate) await setUpdateAvailable(false);
    }
  }
  log(`Done: ${count} screenshots saved`);
} catch (error) {
  log(`Failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  log('Restoring settings and closing Chrome');
  for (const setting of touched) {
    await setSetting(
      setting,
      original[setting] ?? (setting === 'theme' ? 'system' : false),
    ).catch(() => {});
  }
  await browser.close();
}
