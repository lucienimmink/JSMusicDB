import { existsSync } from 'node:fs';
import { mkdir, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import puppeteer from 'puppeteer-core';
import {
  clearCachedListens,
  installMocks,
  sinceMockedCall,
} from './screenshots-mocks.mjs';

const { values: options } = parseArgs({
  options: {
    url: { type: 'string', default: 'http://localhost:5173' },
    // what plays while the screenshots are taken: an album by its name (or
    // its path, as in the address bar), and the track to start at
    album: { type: 'string', default: 'Aspiral' },
    artist: { type: 'string', default: 'Epica' },
    track: { type: 'string', default: 'Arcana' },
    // the folder whose files are dropped for the drop to play screenshots
    drop: { type: 'string' },
    login: { type: 'boolean', default: false },
    // where the screenshots go, to compare them with those in public/assets
    output: { type: 'string', default: 'public/assets' },
    only: { type: 'string' },
    // wide or narrow, to take only the screenshots of that size
    size: { type: 'string' },
    chrome: { type: 'string', default: process.env.CHROME_PATH },
  },
});

const PROFILE = resolve('.screenshots-profile');
const OUTPUT = resolve(options.output);

const VIEWPORTS = {
  wide: { width: 1920, height: 1040, deviceScaleFactor: 1, suffix: '' },
  // below the app's 576px breakpoint, so the phone layout shows: the view
  // switcher as a bar at the bottom and the view's title in the header bar.
  // 20:9 and twice the pixels, as phones have: 824×1830 in the end.
  narrow: { width: 412, height: 915, deviceScaleFactor: 2, suffix: '-xs' },
};

const THEMES = ['light', 'dark'];

// Settings that change the layout, the same for every shot unless the shot
// sets them: with your own "Browse with columns" on, wide windows would open
// albums and artists in the column browser instead.
const LAYOUT_DEFAULTS = {
  // a visualizer shows on Now playing
  visual: true,
  browseColumns: false,
  letterBar: false,
  playlistPane: false,
};
// Settings that decide what live data shows: the same for the whole run.
const DATA_SETTINGS = {
  feed: '',
  recentlyListenedLimit: '4',
};
// The DAC player of screenshots-mocks.mjs.
const DAC = 'jsmusicdb:dacplayer01';
const BOTH = ['wide', 'narrow'];

// The equalizer and balance for the Sound shots: a made-up headphone
// correction, as an AutoEQ import gives one, playing, and the balance a
// little to the left, so the row's subtitle and the reset button show.
const DEMO_EQ = {
  enabled: true,
  activePresetId: 'screenshots',
  presets: [
    { id: 'flat', name: 'Flat', autoPreamp: true, preamp: 0, bands: [] },
    {
      id: 'screenshots',
      name: 'Headphones',
      autoPreamp: false,
      preamp: -6.4,
      source: 'Equalizer APO',
      bands: [
        { type: 'low-shelf', frequency: 105, q: 0.7, gain: 5.5, enabled: true },
        { type: 'peak', frequency: 186, q: 0.71, gain: -2.9, enabled: true },
        { type: 'peak', frequency: 2735, q: 1.8, gain: 3.6, enabled: true },
        { type: 'peak', frequency: 6100, q: 4, gain: -4.2, enabled: true },
        {
          type: 'high-shelf',
          frequency: 10000,
          q: 0.7,
          gain: -1.7,
          enabled: true,
        },
      ],
    },
  ],
};
const SOUND = { eq: DEMO_EQ, balance: -0.25 };

// What a setting goes back to when it was not stored before the shots; one that
// is not here goes off.
const RESTORE_DEFAULTS = {
  soundTargets: [],
  deviceName: '',
  smallArt: true,
  showNowPlayingInAlbumOverlay: true,
  theme: 'system',
  visualizer: '',
  balance: 0,
  eq: { enabled: false, activePresetId: 'flat', presets: [] },
  ...DATA_SETTINGS,
};

// Every view is taken in each theme. 'album', 'artist' and 'browse' are
// replaced by the album being played, its artist and the column browser with
// that album selected; 'search' by a search for the artist.
const SHOTS = [
  { name: 'home', route: '/', sizes: BOTH },
  { name: 'album', route: 'album', sizes: BOTH },
  { name: 'album-scrolled', route: 'album', scroll: 600, sizes: BOTH },
  {
    name: 'album-art',
    route: 'album',
    settings: { showNowPlayingInAlbumOverlay: true },
    openAlbumArt: true,
    sizes: BOTH,
  },
  // the Properties dialog of the playing track
  { name: 'properties', route: 'album', openTrackInfo: true, sizes: BOTH },
  // the ⋯ menu of the playing track's row: artist radio, love, go to the
  // artist and Properties (on its own album there is no "Go to album")
  { name: 'track-menu', route: 'album', openTrackMenu: true, sizes: BOTH },
  { name: 'artists', route: '/artists', sizes: BOTH },
  { name: 'letter', route: '/letter/D', sizes: BOTH },
  { name: 'albums', route: '/albums', sizes: BOTH },
  // the ⋯ menu of Albums, to group by name or by year
  {
    name: 'albums-menu',
    route: '/albums',
    openMenu: 'albums-menu',
    sizes: BOTH,
  },
  { name: 'artist', route: 'artist', sizes: BOTH },
  {
    name: 'browse',
    route: 'browse',
    settings: { browseColumns: true },
    // the column browser needs a wide window
    sizes: ['wide'],
  },
  { name: 'years', route: '/albums/by-year', sizes: BOTH },
  { name: 'playlists', route: '/playlists/current', sizes: BOTH },
  {
    name: 'playing',
    route: '/playing',
    settings: { smallArt: false, visualizer: 'spectrum-analyser/bars' },
    settle: 3000,
    sizes: BOTH,
  },
  {
    name: 'playing-playlist',
    route: '/playing',
    settings: { smallArt: false, visualizer: 'spectrum-analyser/bars' },
    openPlaylist: true,
    settle: 3000,
    sizes: BOTH,
  },
  {
    name: 'playing-small-art',
    route: '/playing',
    settings: { smallArt: true, visualizer: 'spectrum-analyser/bars' },
    settle: 3000,
    sizes: ['wide'],
  },
  {
    name: 'playing-led',
    route: '/playing',
    settings: { smallArt: false, visualizer: 'spectrum-analyser/leds' },
    settle: 3000,
    sizes: ['wide'],
  },
  {
    name: 'playing-spectrogram',
    route: '/playing',
    settings: {
      smallArt: false,
      visualizer: 'spectrum-analyser/spectrogram',
    },
    // it shows the last eight seconds
    settle: 9000,
    sizes: ['wide'],
  },
  {
    name: 'playing-vu',
    route: '/playing',
    settings: { smallArt: false, visualizer: 'vu-meters/modern' },
    settle: 3000,
    sizes: ['wide'],
  },
  {
    name: 'playing-vu-classic',
    route: '/playing',
    settings: { smallArt: false, visualizer: 'vu-meters/classic' },
    settle: 3000,
    sizes: ['wide'],
  },
  // the main menu (☰) at the end of the header bar
  { name: 'menu', route: '/', openMenu: 'main-menu', sizes: BOTH },
  // Preferences, About and Keyboard Shortcuts are dialogs over Home: a
  // /settings address opens one, as openDialog does
  { name: 'settings', route: '/settings', sizes: BOTH },
  {
    name: 'settings-appearance',
    route: '/settings/appearance',
    sizes: BOTH,
  },
  // Playback, with the Sound group: the equalizer's row and the balance
  {
    name: 'settings-playback',
    route: '/settings/playback',
    settings: SOUND,
    sizes: BOTH,
  },
  // the Equalizer page: its preset and the graph, then the bands and preamp
  {
    name: 'settings-equalizer',
    route: '/settings/playback',
    settings: SOUND,
    openEqualizer: 'top',
    sizes: BOTH,
  },
  {
    name: 'settings-equalizer-bands',
    route: '/settings/playback',
    settings: SOUND,
    openEqualizer: 'bands',
    sizes: BOTH,
  },
  { name: 'update', route: '/settings', fakeUpdate: true, sizes: BOTH },
  { name: 'about', route: '/settings/about', sizes: BOTH },
  { name: 'shortcuts', route: '/', openDialog: 'shortcuts', sizes: BOTH },
  // the search bar, open with the results for the artist
  { name: 'search', route: 'search', sizes: BOTH },
  // Drop to play: the overlay while files are dragged over the album, then
  // the files of --drop opened as from Open Files…, in their playlist and in
  // Upload to collection. A drop stops the music, so these come last.
  { name: 'drop', route: 'album', dragOverlay: true, sizes: BOTH },
  { name: 'dropped', route: '/playlists/current', drop: true, sizes: BOTH },
  {
    name: 'upload',
    route: '/playlists/current',
    drop: true,
    openUpload: true,
    sizes: BOTH,
  },
  // Play on, with the made-up devices of screenshots-mocks.mjs: the menu (on
  // a phone in the Now playing menu), playing on the TV, and this app
  // played on from a phone. Last, as being played on changes the playlist.
  {
    name: 'play-on',
    route: 'album',
    narrowRoute: '/playing',
    openPlayOn: true,
    sizes: BOTH,
  },
  // the DAC player shared with other programs, for the website: its choice,
  // and the equalizer that can be used there
  {
    name: 'settings-play-on-shared',
    route: '/settings/playback',
    scrollTo: '>>> #play-on-title',
    settings: { ...SOUND, deviceName: 'Laptop' },
    shareDac: true,
    sizes: ['narrow'],
  },
  {
    name: 'settings-sound-on-dac',
    route: '/settings/playback',
    settings: { ...SOUND, soundTargets: [DAC] },
    shareDac: true,
    playOn: DAC,
    scrollTo: '>>> [name="use-on-device"]',
    sizes: ['narrow'],
  },
  {
    name: 'playing-on-device',
    route: '/playing',
    playOn: 'cast:living-room',
    sizes: BOTH,
  },
  {
    name: 'settings-play-on',
    route: '/settings/playback',
    scrollTo: '>>> #play-on-title',
    settings: { ...SOUND, deviceName: 'Laptop' },
    sizes: BOTH,
  },
  {
    name: 'played-from-device',
    route: '/playing',
    playedFrom: 'Android phone',
    sizes: BOTH,
  },
  { name: 'login', route: '/', login: 'mp3stream', sizes: BOTH },
  { name: 'login-lastfm', route: '/', login: 'lastfm', sizes: BOTH },
  {
    name: 'login-listenbrainz',
    route: '/',
    login: 'listenbrainz',
    sizes: BOTH,
  },
  // what a TV shows of the playing track: a page of its own, the same in both
  // themes, so one file without a theme in its name
  { name: 'cast-receiver', castReceiver: true, sizes: ['wide'] },
];

const LOGIN_TAGS = {
  mp3stream: 'mp3stream-login',
  lastfm: 'lastfm-login',
  listenbrainz: 'listenbrainz-login',
};

// Shown in the sign-in screens instead of the real account and server.
const DUMMY_LOGIN = {
  username: 'demo',
  password: 'not-a-real-password',
  server: 'https://music.example.com',
  token: 'not-a-real-token-0000-0000-000000000000',
};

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

if (options.size && !VIEWPORTS[options.size]) {
  console.error('--size is wide or narrow.');
  process.exit(1);
}
const isWantedSize = size => !options.size || size === options.size;
const wanted = options.only?.split(',').map(name => name.trim());
const unknown = wanted?.filter(name => !SHOTS.some(shot => shot.name === name));
if (unknown?.length) {
  console.error(
    `Unknown screenshot ${unknown.join(', ')}; choose from ${SHOTS.map(({ name }) => name).join(', ')}.`,
  );
  process.exit(1);
}
// The shots of dropped files need a folder to drop: without one they are left
// out of a full run, and asking for them is an error.
const needsDrop = shot => shot.drop && !options.drop;
const chosen = SHOTS.filter(({ name }) => !wanted || wanted.includes(name));
const leftOut = options.login ? [] : chosen.filter(needsDrop);
if (leftOut.length) {
  const names = leftOut.map(({ name }) => name).join(',');
  const hint = `--only ${names} --drop <folder with an album>`;
  if (wanted) {
    console.error(`Pass a folder to drop: ${hint}`);
    process.exit(1);
  }
  console.log(`Leaving out ${names}; to take them: ${hint}`);
}
const shots = chosen
  .filter(shot => !needsDrop(shot))
  .map(shot => ({ ...shot, sizes: shot.sizes.filter(isWantedSize) }))
  .filter(shot => shot.sizes.length)
  // those last: a dropped file stays in the player, and can't go to a device
  .sort((a, b) => Number(Boolean(a.drop)) - Number(Boolean(b.drop)));

try {
  await fetch(options.url);
} catch {
  console.error(`${options.url} is not reachable: start the app first.`);
  process.exit(1);
}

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

const sleep = ms => new Promise(done => setTimeout(done, ms));

// Reads the login keys the app keeps in IndexedDB (idb-keyval).
const readLogins = page =>
  page.evaluate(
    () =>
      new Promise(done => {
        const request = indexedDB.open('keyval-store');
        request.onupgradeneeded = () =>
          request.result.createObjectStore('keyval');
        request.onsuccess = () => {
          const store = request.result
            .transaction('keyval')
            .objectStore('keyval');
          const jwt = store.get('jwt');
          const sk = store.get('sk');
          const settings = store.get('settings');
          const skipped = store.get('listenbrainz-skipped');
          skipped.onsuccess = () =>
            done({
              server: !!jwt.result,
              lastfm: !!sk.result,
              listenbrainz:
                !!settings.result?.listenbrainzToken || skipped.result === true,
            });
          skipped.onerror = () => done({});
        };
        request.onerror = () => done({});
      }),
  );

const forgetServerLogin = page =>
  page.evaluate(
    () =>
      new Promise((done, failed) => {
        const request = indexedDB.open('keyval-store');
        request.onupgradeneeded = () =>
          request.result.createObjectStore('keyval');
        request.onerror = () => failed(request.error);
        request.onsuccess = () => {
          const transaction = request.result.transaction('keyval', 'readwrite');
          transaction.objectStore('keyval').delete('jwt');
          transaction.oncomplete = () => done();
          transaction.onerror = () => failed(transaction.error);
        };
      }),
  );

const missingLogins = ({ server, lastfm, listenbrainz }) =>
  [
    !server && 'music server',
    !lastfm && 'Last.fm (or "Skip")',
    !listenbrainz && 'ListenBrainz (or "Skip")',
  ].filter(Boolean);

if (options.login) {
  const browser = await launch(false);
  const [page] = await browser.pages();
  await page.goto(options.url);
  // A saved login may have expired, which only the server knows: without it,
  // the app asks for a new one.
  await forgetServerLogin(page);
  await page.reload();
  console.log(
    'Log in to your music server, Last.fm and ListenBrainz (or skip Last.fm and ListenBrainz). The window closes by itself once all three are saved.',
  );
  const chrome = browser.process();
  const closed = new Promise(done => {
    if (!chrome || chrome.exitCode !== null) done();
    else chrome.once('exit', done);
  });
  let missing = ['music server', 'Last.fm', 'ListenBrainz'];
  let windowClosed = false;
  void closed.then(() => (windowClosed = true));
  while (!windowClosed) {
    const logins = await readLogins(page).catch(() => null);
    if (logins) {
      missing = missingLogins(logins);
      if (missing.length === 0) {
        await browser.close();
        break;
      }
    }
    await Promise.race([closed, sleep(1000)]);
  }
  if (missing.length) {
    console.error(`Window closed before logging in to: ${missing.join(', ')}.`);
    process.exit(1);
  }
  console.log('Login saved.');
  process.exit(0);
}

log(`Launching ${executablePath}`);
const browser = await launch(true);
const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 1040 });
await installMocks(page, { album: options.album });
await mkdir(OUTPUT, { recursive: true });

const waitForApp = async () => {
  await page.waitForFunction(
    ready => {
      const root = document.querySelector('lit-musicdb')?.shadowRoot;
      return (
        root &&
        !document.querySelector('.loader:not([hidden])') &&
        root.querySelector(ready)
      );
    },
    { timeout: 60000 },
    ['view-switcher', ...Object.values(LOGIN_TAGS)].join(),
  );
};

const assertLoggedIn = async () => {
  const missing = missingLogins(await readLogins(page));
  if (missing.length) {
    console.error(
      `Not logged in to ${missing.join(' and ')}: run "pnpm screenshots --login" first.`,
    );
    await browser.close();
    process.exit(1);
  }
};

// The requests a page is waiting on. Streams that stay open while music
// plays (the audio itself, event streams, sockets) never finish, so they do
// not count: with them, the network is never idle. Neither do requests from
// before the navigation: the audio stream is not always typed as media, and
// a scrobble may never report back.
const STREAMS = new Set(['media', 'eventsource', 'websocket']);
const pending = new Set();
page.on('request', request => {
  if (!STREAMS.has(request.resourceType())) pending.add(request);
});
for (const done of ['requestfinished', 'requestfailed']) {
  page.on(done, request => pending.delete(request));
}

/** Waits until no request, real or mocked, has been pending for `idle` ms, or
 * `timeout`. */
const networkIdle = async ({ idle = 500, timeout = 8000 } = {}) => {
  const end = Date.now() + timeout;
  let quietSince = Date.now();
  while (Date.now() < end) {
    if (pending.size) quietSince = Date.now();
    else if (
      Date.now() - quietSince >= idle &&
      (await sinceMockedCall(page)) >= idle
    ) {
      return true;
    }
    await sleep(50);
  }
  return false;
};

const navigate = async (path, { settle = true } = {}) => {
  pending.clear();
  await page.evaluate(path => {
    history.pushState({ path }, '', path);
    dispatchEvent(new PopStateEvent('popstate', { state: { path } }));
  }, path);
  if (!settle) return;
  if (!(await networkIdle())) {
    const urls = [...pending].map(request => request.url().split('?')[0]);
    log(`  ${path}: still waiting on ${urls.join(', ')} after 8s, continuing`);
  }
};

// Closes the dialogs, menus and the search bar a shot left open: the next
// page is taken without them.
const closeOverlays = () =>
  page.evaluate(() => {
    const app = document.querySelector('lit-musicdb');
    for (const host of app.shadowRoot.querySelectorAll(
      'preferences-dialog, about-dialog, shortcuts-dialog, track-info-modal',
    )) {
      host.shadowRoot?.querySelector('dialog[open]')?.close();
    }
    // a menu left open would close at the click that is to open it
    const closeMenus = root => {
      for (const element of root.querySelectorAll('*')) {
        if (element.matches(':popover-open')) element.hidePopover();
        if (element.shadowRoot) closeMenus(element.shadowRoot);
      }
    };
    closeMenus(app.shadowRoot);
    app.navigation.requestSearch('close');
  });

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

// Shows the drop overlay, as while files are dragged over the window.
const setDragging = dragging =>
  page.evaluate(dragging => {
    const app = document.querySelector('lit-musicdb');
    app.dropZone.dragging = dragging;
    app.requestUpdate();
  }, dragging);

const openAlbumArt = async () => {
  const art = await page
    .waitForSelector('>>> [data-testid="album-art"]', { timeout: 10000 })
    .catch(() => {
      throw new Error(`No album art to open on ${page.url()}`);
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

// Opens a menu of the header bar: main-menu or albums-menu.
const openMenu = async tag => {
  const button = await page.waitForSelector(`>>> ${tag} >>> .menu-button`, {
    timeout: 10000,
  });
  await button.click();
  await page.waitForSelector(`>>> ${tag} >>> [popover]:popover-open`, {
    timeout: 10000,
  });
};

// Opens the ⋯ menu of the playing track's row, with a click as a person
// would: the menu takes the focus without marking an item. It waits for
// the Last.fm lookup that adds "Love track" or "Unlove track".
const openTrackMenu = async () => {
  const button = await page.waitForSelector(
    '>>> track-in-list >>> .track.active .menu-button',
    { timeout: 10000 },
  );
  await button.click();
  await page.waitForSelector('>>> track-in-list >>> #track-menu:popover-open', {
    timeout: 10000,
  });
  // "Love track" or "Unlove track"
  await page
    .waitForSelector(
      '>>> track-in-list >>> #track-menu:popover-open ::-p-text(ove track)',
      { timeout: 5000 },
    )
    .catch(() => log('  no Love track item: is Last.fm linked?'));
};

// Opens the Properties of the playing track, from its row's ⋯ menu.
const openTrackInfo = async () => {
  await openTrackMenu();
  const properties = await page.waitForSelector(
    '>>> track-in-list >>> #track-menu:popover-open [role=menuitem]:last-child',
    { timeout: 10000 },
  );
  await properties.evaluate(element => element.click());
  await page.waitForSelector('>>> track-info-modal >>> dialog[open]', {
    timeout: 10000,
  });
};

// Opens the Equalizer page of Preferences › Playback, at its top or
// scrolled to its bands.
const openEqualizer = async part => {
  const row = await page.waitForSelector(
    '>>> equalizer-preferences >>> .equalizer-row',
    { timeout: 10000 },
  );
  await row.evaluate(element => element.click());
  await page.waitForSelector('>>> equalizer-preferences >>> .graph', {
    timeout: 10000,
  });
  if (part === 'bands') {
    const bands = await page.waitForSelector(
      '>>> equalizer-preferences >>> .bands-frame',
      { timeout: 10000 },
    );
    await bands.evaluate(element => element.scrollIntoView({ block: 'start' }));
  }
};

// Play on's menu: in the player bar, or on a phone in the Now playing menu.
const openPlayOn = size =>
  openMenu(size === 'narrow' ? 'now-playing-menu' : 'play-on-menu');

// As if the choice of the DAC player was changed.
const setDacMode = mode =>
  page.evaluate(
    (id, mode) => {
      const { targets } = document.querySelector('lit-musicdb');
      const target = targets.targets.find(target => target.id === id);
      targets.handle({
        type: 'target-updated',
        target: {
          ...target,
          capabilities: { ...target.capabilities, sound: mode === 'shared' },
          output: { ...target.output, mode },
        },
      });
    },
    DAC,
    mode,
  );

// Plays on a device of screenshots-mocks.mjs, or on this device again.
const playOn = async targetId => {
  await page.evaluate(
    id => document.querySelector('lit-musicdb').targets.select(id),
    targetId,
  );
  if (targetId) {
    await page.waitForSelector('>>> play-on-menu >>> .menu-button.remote', {
      timeout: 10000,
    });
  }
};

// The album that plays, as if the phone had sent it: the pill shows.
const playedFrom = async from => {
  await page.evaluate(async from => {
    const app = document.querySelector('lit-musicdb');
    const player = app.shadowRoot.querySelector('lit-player');
    const { playlist, track } = player;
    const index = playlist.index ?? 0;
    const trackIds = playlist.tracks.map(({ id }) => id);
    await app.receiver.handle({
      requestId: 'screenshots',
      type: 'load',
      trackId: track.id,
      positionMs: Math.round((player.output.position() ?? 0) * 1000),
      autoplay: true,
      next: trackIds.slice(index + 1, index + 4),
      playlist: { name: playlist.name, trackIds, index },
      from,
      fromTargetId: 'jsmusicdb:androidphone1',
    });
  }, from);
  await page.waitForSelector('>>> .controlled-from', { timeout: 10000 });
};

// Takes the music back, as the × on the pill does.
const takeBack = () =>
  page.evaluate(() =>
    document.querySelector('lit-musicdb').receiver.takeOver(),
  );

// Opens the playlist: the panel over Now playing, or the sheet over it on a
// phone. The next shot closes it: LAYOUT_DEFAULTS has the pane closed, and the
// sheet goes with the page, which is re-rendered via home.
const openPlaylist = async () => {
  const toggle = await page.waitForSelector(
    '>>> now-playing >>> .playlist-button',
    {
      timeout: 10000,
    },
  );
  await toggle.evaluate(element => element.click());
  await page.waitForSelector('>>> now-playing >>> .wrapper.playlist-shown', {
    timeout: 10000,
  });
  // the sheet takes the focus, with a ring as no pointer opened it here
  await page.evaluate(() => {
    let element = document.activeElement;
    while (element?.shadowRoot?.activeElement) {
      element = element.shadowRoot.activeElement;
    }
    element?.blur();
  });
};

// Shows a sign-in screen over the app without signing out, through the
// dev-server-only toggleLogin(), and fills it with DUMMY_LOGIN.
const showLogin = async kind => {
  const tag = LOGIN_TAGS[kind];
  const available = await page.evaluate(
    () => typeof window.toggleLogin === 'function',
  );
  if (!available) {
    throw new Error(
      'toggleLogin() is missing: take the sign-in screenshots on the dev server (pnpm start)',
    );
  }
  await page.evaluate(kind => window.toggleLogin(kind, false), kind);
  await page.waitForFunction(
    tag =>
      document
        .querySelector('lit-musicdb')
        ?.shadowRoot?.querySelector(tag)
        ?.shadowRoot?.querySelector('form'),
    { timeout: 10000 },
    tag,
  );
  // let the screen read the stored server first, so it is overwritten below
  await sleep(500);
  await page.evaluate(
    async (tag, data) => {
      const login = document
        .querySelector('lit-musicdb')
        .shadowRoot.querySelector(tag);
      for (const [field, value] of Object.entries(data)) {
        if (field in login) login[field] = value;
      }
      login.requestUpdate();
      await login.updateComplete;
      for (const [field, value] of Object.entries(data)) {
        const input = login.shadowRoot.querySelector(`#${field}`);
        if (input) input.value = value;
      }
      login.shadowRoot.activeElement?.blur();
    },
    tag,
    DUMMY_LOGIN,
  );
  await page.mouse.move(0, 0);
};

// What a drop of --drop takes: audio, playlists, cue sheets and cover art.
const DROPPABLE =
  /\.(flac|mp3|m4a|aac|ogg|oga|opus|wav|aiff?|cue|m3u8?|jpe?g|png|webp)$/i;
const AUDIO = /\.(flac|mp3|m4a|aac|ogg|oga|opus|wav|aiff?)$/i;

let dropped = false;

// Waits until the labels of the dropped files stay the same for 3 seconds:
// they say whether the collection has a file once it is matched.
const labelsSettled = () =>
  page
    .waitForFunction(
      () => {
        const texts = [];
        const walk = root => {
          for (const element of root.querySelectorAll('*')) {
            if (element.localName === 'dropped-label')
              texts.push(element.shadowRoot?.textContent.trim());
            if (element.shadowRoot) walk(element.shadowRoot);
          }
        };
        walk(document);
        const now = texts.join('|');
        if (now !== window.droppedLabels) {
          window.droppedLabels = now;
          window.droppedSince = Date.now();
        }
        return Date.now() - window.droppedSince > 3000;
      },
      { timeout: 60000, polling: 250 },
    )
    .catch(() => log('  the labels of the dropped files keep changing'));

// Opens the files of --drop as Open Files… in the main menu does, once, and
// waits until their playlist shows every track with its label.
const dropFiles = async () => {
  if (dropped) return;
  if (!options.drop) {
    throw new Error('Pass --drop <folder> with an album for the drop shots');
  }
  const folder = resolve(options.drop);
  const files = (await readdir(folder, { withFileTypes: true }))
    .filter(entry => entry.isFile() && DROPPABLE.test(entry.name))
    .map(entry => resolve(folder, entry.name))
    .sort();
  const tracks = files.filter(file => AUDIO.test(file)).length;
  if (!tracks) throw new Error(`No audio files in ${folder}`);
  log(`Dropping ${files.length} files from ${folder}`);
  const input = await page.waitForSelector('>>> main-menu >>> #open-files', {
    timeout: 10000,
  });
  await input.uploadFile(...files);
  await navigate('/playlists/current');
  await page
    .waitForFunction(
      count => {
        const labels = [];
        const walk = root => {
          for (const element of root.querySelectorAll('*')) {
            if (element.localName === 'dropped-label') labels.push(element);
            if (element.shadowRoot) walk(element.shadowRoot);
          }
        };
        walk(document);
        return labels.length >= count;
      },
      { timeout: 60000 },
      // the list is virtual: only the rows on screen are there
      Math.min(tracks, 8),
    )
    .catch(() => {
      throw new Error('The dropped playlist did not show within 60s');
    });
  // tags are read in the background, and looked up online
  await networkIdle({ idle: 1500, timeout: 30000 });
  await labelsSettled();
  dropped = true;
};

// Opens Upload to collection for the dropped playlist, with "Upload and
// overwrite everything" on when the collection has the files already, and
// waits until they are read and the server knows where each one goes.
const openUpload = async () => {
  const button = await page
    .waitForSelector('>>> upload-action >>> button', { timeout: 10000 })
    .catch(() => {
      throw new Error('No Upload to collection: may this account upload?');
    });
  await button.evaluate(element => element.click());
  await page.waitForSelector('>>> upload-dialog >>> dialog[open]', {
    timeout: 10000,
  });
  const ready = () =>
    page.waitForFunction(
      () => {
        const phase = document.querySelector('upload-dialog')?.job?.phase;
        return phase === 'ready' || phase === 'failed' || !phase;
      },
      { timeout: 600000, polling: 500 },
    );
  await ready();
  const empty = await page.evaluate(
    () => !document.querySelector('upload-dialog').job,
  );
  if (empty) {
    log('  everything is in the collection: turning on overwrite everything');
    const toggle = await page.waitForSelector(
      '>>> upload-dialog >>> input[role=switch]',
      { timeout: 10000 },
    );
    await toggle.evaluate(element => element.click());
    await sleep(500);
    log('  reading the files');
    await ready();
  }
};

// Closes Upload to collection; the server forgets the upload, as nothing
// was sent.
const cancelUpload = () =>
  page.evaluate(async () => {
    const dialog = document.querySelector('upload-dialog');
    await dialog?.job?.cancel();
    dialog?.shadowRoot?.querySelector('dialog[open]')?.close();
  });

const hideLogin = kind => page.evaluate(kind => window.toggleLogin(kind), kind);

// The album's path, as in the address bar; found by its name if need be.
let album = options.album.startsWith('/') ? options.album : undefined;

// What the app shows, for when a step does not find what it waits for.
const appState = () =>
  page.evaluate(() => {
    const app = document.querySelector('lit-musicdb');
    const root = app?.shadowRoot;
    const outlet = root?.querySelector('#outlet');
    const search = outlet?.querySelector('search-nav')?.shadowRoot;
    const text = node =>
      (node?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 160);
    return {
      address: location.pathname,
      route: app?.route,
      loading: !!document.querySelector('.loader:not([hidden])'),
      signIn: [
        ...(root?.querySelectorAll(
          'mp3stream-login, lastfm-login, listenbrainz-login',
        ) ?? []),
      ].map(element => element.localName),
      page: outlet?.firstElementChild?.localName ?? null,
      search: search ? text(search) : null,
    };
  });

const same = (a = '', b = '') =>
  a.trim().localeCompare(b.trim(), undefined, { sensitivity: 'base' }) === 0;

const pickAlbum = async () => {
  if (album) return;
  const { album: name, artist } = options;
  log(`Searching for "${name}" by ${artist}`);
  // The app shows its first page once the library has loaded. A navigation
  // before that is overtaken by it, and leaves the page empty.
  await page
    .waitForFunction(
      () =>
        document
          .querySelector('lit-musicdb')
          ?.shadowRoot?.querySelector('#outlet > *'),
      { timeout: 30000 },
    )
    .catch(async () =>
      log(
        `  the first page did not show within 30s: ${JSON.stringify(await appState())}`,
      ),
    );
  // the album results: [path, album, artist]
  let results = [];
  for (let attempt = 1; attempt <= 3 && !results.length; attempt++) {
    if (attempt > 1) {
      log(`  no results yet, searching again (${attempt}/3)`);
      // the app ignores a navigation to the page it is on: go via home
      await navigate('/', { settle: false });
    }
    await navigate(`/search/${encodeURIComponent(name)}`);
    results = await page
      .waitForFunction(
        () => {
          const links = document
            .querySelector('lit-musicdb')
            ?.shadowRoot?.querySelector('search-nav')
            ?.shadowRoot?.querySelectorAll('app-link[href*="/album/"]');
          return links?.length
            ? [...links].map(link => [
                link.getAttribute('href'),
                link.querySelector('.album')?.textContent ?? '',
                link.querySelector('album-art')?.getAttribute('artist') ?? '',
              ])
            : false;
        },
        { timeout: 10000 },
      )
      .then(handle => handle.jsonValue())
      .catch(() => []);
  }
  const match = results.find(
    ([, found, by]) => same(found, name) && same(by, artist),
  );
  if (match) {
    album = decodeURI(match[0]);
    log(`  using ${album}`);
    return;
  }
  log(`  the app shows: ${JSON.stringify(await appState())}`);
  if (results.length) {
    log(
      `  albums found: ${results.map(([, found, by]) => `"${found}" by ${by}`).join(', ')}`,
    );
  }
  throw new Error(
    `"${name}" by ${artist} is not in the library: pass another with --album and --artist`,
  );
};

/** The title of the track the player is on, if any. */
const playingTitle = () =>
  page.evaluate(
    () =>
      document
        .querySelector('lit-musicdb')
        ?.shadowRoot?.querySelector('lit-player')?.track?.title,
  );

const startPlayback = async () => {
  const current = await audioState();
  const title = await playingTitle();
  if (
    current.found &&
    !current.paused &&
    current.time > 1 &&
    same(title, options.track)
  ) {
    log(`"${title}" is already playing`);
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
  let row;
  for (const track of tracks) {
    const trackTitle = await track.evaluate(element => element.track?.title);
    if (same(trackTitle, options.track)) {
      row = track;
      break;
    }
  }
  if (!row) {
    throw new Error(
      `No track "${options.track}" on ${album}: pass another with --track`,
    );
  }
  await row.evaluate(element => element.click());
  log(`Clicked "${options.track}", waiting for audio to start`);
  const deadline = Date.now() + 45000;
  let lastReport = 0;
  let clickedAgain = false;
  for (;;) {
    const state = await audioState();
    // a resumed playlist may already be playing another track: wait for ours
    const ours = same(await playingTitle(), options.track);
    if (ours && !state.paused && state.time > 3) break;
    if (!ours && !clickedAgain && Date.now() > deadline - 35000) {
      log(`  still on "${await playingTitle()}", clicking again`);
      await row.evaluate(element => element.click());
      clickedAgain = true;
    }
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
  log(`Playing "${await playingTitle()}"`);
};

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
const touched = new Set(['theme', ...Object.keys(DATA_SETTINGS)]);
await clearCachedListens(page);
for (const [setting, value] of Object.entries(DATA_SETTINGS)) {
  await setSetting(setting, value);
}

const total = shots.reduce(
  (sum, shot) =>
    sum + (shot.castReceiver ? 1 : shot.sizes.length * THEMES.length),
  0,
);
let count = 0;

// Holds the playing track at one minute, so the progress and the time are the
// same in every run. At speed 0 the app still shows it as playing.
const pinPlayback = () =>
  page.evaluate(async () => {
    const audio = document
      .querySelector('lit-musicdb')
      ?.shadowRoot?.querySelector('lit-player')
      ?.shadowRoot?.querySelector('audio');
    if (!audio || audio.paused || !Number.isFinite(audio.duration)) return;
    const next = type =>
      new Promise(done => {
        audio.addEventListener(type, done, { once: true });
        setTimeout(done, 5000);
      });
    audio.playbackRate = 0;
    const at = Math.min(60, audio.duration / 4);
    // the app draws the progress once a second: by way of another second, it
    // draws this one too
    for (const time of [at / 2, at]) {
      const seeked = next('seeked');
      audio.currentTime = time;
      await seeked;
      audio.dispatchEvent(new Event('timeupdate'));
    }
    audio.dispatchEvent(new Event('progress'));
    await new Promise(done =>
      requestAnimationFrame(() => requestAnimationFrame(done)),
    );
  });

// Ends transitions, also those that start meanwhile, and stops what keeps
// moving at its first frame.
const settleAnimations = () =>
  page.evaluate(async () => {
    // a document's animations leave out those in shadow roots
    const animationsIn = root => [
      ...root.getAnimations(),
      ...[...root.querySelectorAll('*')].flatMap(({ shadowRoot }) =>
        shadowRoot ? animationsIn(shadowRoot) : [],
      ),
    ];
    window.heldAnimations = [];
    let quietFrames = 0;
    for (let frame = 0; frame < 60 && quietFrames < 5; frame++) {
      const running = animationsIn(document).filter(
        // not those that follow the scroll position: they keep still
        ({ playState, timeline }) =>
          playState === 'running' && timeline instanceof DocumentTimeline,
      );
      quietFrames = running.length ? 0 : quietFrames + 1;
      for (const animation of running) {
        if (Number.isFinite(animation.effect?.getComputedTiming().endTime)) {
          animation.finish();
        } else {
          animation.pause();
          animation.currentTime = 0;
          window.heldAnimations.push(animation);
        }
      }
      await new Promise(done => requestAnimationFrame(done));
    }
  });

const releasePlayback = () =>
  page.evaluate(() => {
    const audio = document
      .querySelector('lit-musicdb')
      ?.shadowRoot?.querySelector('lit-player')
      ?.shadowRoot?.querySelector('audio');
    if (audio) audio.playbackRate = 1;
    for (const animation of window.heldAnimations ?? []) animation.play();
  });

const takeShot = async (shot, theme, size, routes = {}) => {
  const viewport = VIEWPORTS[size];
  const name = `screenshot-${shot.name}-${theme}${viewport.suffix}`;
  const shotRoute =
    size === 'narrow' && shot.narrowRoute ? shot.narrowRoute : shot.route;
  const route = routes[shotRoute] ?? shotRoute;
  count++;
  log(
    `[${count}/${total}] ${name}: ${route}, ${viewport.width}x${viewport.height}`,
  );
  await page.setViewport({
    width: viewport.width,
    height: viewport.height,
    deviceScaleFactor: viewport.deviceScaleFactor,
  });
  await closeOverlays();
  await setSetting('theme', theme);
  const settings = { ...LAYOUT_DEFAULTS, ...shot.settings };
  for (const [setting, value] of Object.entries(settings)) {
    touched.add(setting);
    await setSetting(setting, value);
  }
  // the sign-in screens cover the whole app, so they stay on the home page
  if (!shot.login) {
    // via home, so the page renders afresh; home itself need not settle
    if (route !== '/') await navigate('/', { settle: false });
    await navigate(route);
  }
  if (shot.drop) await dropFiles();
  if (shot.scroll) {
    await page.evaluate(y => window.scrollTo(0, y), shot.scroll);
  }
  if (shot.dragOverlay) {
    await setDragging(true);
    await page.waitForSelector('>>> .drop-overlay', { timeout: 10000 });
  }
  if (shot.openUpload) await openUpload();
  if (shot.shareDac) await setDacMode('shared');
  if (shot.playOn) await playOn(shot.playOn);
  if (shot.playedFrom) await playedFrom(shot.playedFrom);
  if (shot.openPlayOn) await openPlayOn(size);
  if (shot.scrollTo) {
    const target = await page.waitForSelector(shot.scrollTo, {
      timeout: 10000,
    });
    await target.evaluate(element =>
      element.scrollIntoView({ block: 'start' }),
    );
  }
  if (shot.openAlbumArt) await openAlbumArt();
  if (shot.openPlaylist) await openPlaylist();
  if (shot.openMenu) await openMenu(shot.openMenu);
  if (shot.openTrackInfo) await openTrackInfo();
  if (shot.openTrackMenu) await openTrackMenu();
  if (shot.openEqualizer) await openEqualizer(shot.openEqualizer);
  // Only the update shot shows the banner: a real update the app found
  // during the run is hidden from the others.
  await setUpdateAvailable(Boolean(shot.fakeUpdate));
  if (shot.openDialog) {
    await page.evaluate(
      dialog =>
        document.querySelector('lit-musicdb').navigation.openDialog(dialog),
      shot.openDialog,
    );
  }
  if (shot.login) await showLogin(shot.login);
  await sleep(shot.settle ?? 1500);
  await pinPlayback();
  await settleAnimations();
  const file = resolve(OUTPUT, `${name}.webp`);
  await page.screenshot({ path: file, type: 'webp', quality: 85 });
  await releasePlayback();
  log(`  saved ${file}`);
  if (shot.openAlbumArt) await page.keyboard.press('Escape');
  if (shot.dragOverlay) await setDragging(false);
  if (shot.openUpload) {
    await page.evaluate(() =>
      document
        .querySelector('upload-dialog')
        .shadowRoot.querySelector('dialog[open]')
        ?.close(),
    );
  }
  if (shot.fakeUpdate) await setUpdateAvailable(false);
  if (shot.playOn) await playOn(undefined);
  if (shot.shareDac) await setDacMode('exclusive');
  if (shot.playedFrom) await takeBack();
  if (shot.login) await hideLogin(shot.login);
};

// Stands in for the Cast Web Receiver SDK, which only runs on a Cast device:
// it says that `media` was loaded, and plays at one minute.
const castSdk = (media, seconds) => {
  let element;
  const listeners = [];
  const player = {
    setMediaElement: audio => {
      element = audio;
      Object.defineProperties(element, {
        duration: { value: seconds },
        currentTime: { value: Math.min(60, seconds / 4) },
      });
    },
    setMessageInterceptor: () => {},
    getMediaInformation: () => media,
    getPlayerState: () => 'PLAYING',
    addEventListener: (types, listener) =>
      listeners.push([[types].flat(), listener]),
  };
  const context = {
    getPlayerManager: () => player,
    addCustomMessageListener: () => {},
    sendCustomMessage: () => {},
    setLoggerLevel: () => {},
    start: () => {
      const type = 'PLAYER_LOAD_COMPLETE';
      for (const [types, listener] of listeners) {
        if (types.includes(type)) listener({ type });
      }
    },
  };
  window.cast = {
    framework: {
      CastReceiverContext: { getInstance: () => context },
      CastReceiverOptions: class {},
      // every name is its own value
      events: { EventType: new Proxy({}, { get: (_, name) => name }) },
      messages: { MessageType: { LOAD: 'LOAD' } },
      system: { MessageType: { JSON: 'JSON' } },
      LoggerLevel: { DEBUG: 0, INFO: 1 },
    },
  };
};

// The Cast receiver (site-src/cast/) with the playing track, as the dev server
// serves it, at the size of a TV.
const takeCastReceiver = async ({ name }) => {
  count++;
  log(`[${count}/${total}] screenshot-${name}: 1920x1080`);
  await navigate('/playing');
  const art = await page.waitForFunction(
    () => {
      const images = [];
      const walk = root => {
        for (const element of root.querySelectorAll('*')) {
          if (element.localName === 'album-art' && !element.loading) {
            const image =
              element.shadowRoot?.querySelector('img:not(.default)');
            if (image?.complete && image.naturalWidth > 1) images.push(image);
          }
          if (element.shadowRoot) walk(element.shadowRoot);
        }
      };
      walk(document);
      return images.toSorted((a, b) => b.naturalWidth - a.naturalWidth)[0]?.src;
    },
    { timeout: 20000, polling: 250 },
  );
  const url = await art.jsonValue();
  const { media, seconds } = await page.evaluate(url => {
    const { track, playlist } = document
      .querySelector('lit-musicdb')
      .shadowRoot.querySelector('lit-player');
    const next =
      playlist.tracks[
        playlist.tracks.findIndex(({ id }) => id === track.id) + 1
      ];
    return {
      seconds: track.duration / 1000,
      media: {
        metadata: {
          title: track.title,
          artist: track.credit,
          albumName: track.album.name,
          images: [{ url }],
        },
        customData: next && {
          next: { title: next.title, artist: next.credit },
        },
      },
    };
  }, url);
  const tv = await browser.newPage();
  try {
    await tv.setViewport({ width: 1920, height: 1080 });
    await tv.setRequestInterception(true);
    tv.on('request', request => {
      if (!request.url().includes('/cast_receiver_framework.js')) {
        return request.continue();
      }
      return request.respond({
        contentType: 'text/javascript',
        body: `(${castSdk})(${JSON.stringify(media)}, ${seconds})`,
      });
    });
    await tv.goto(new URL('/site-src/cast/index.html', options.url).href);
    await tv.waitForFunction(
      () => {
        const image = document.querySelector('.art img');
        return (
          image.complete &&
          image.naturalWidth > 1 &&
          // the accent, from the art
          document.documentElement.style.getPropertyValue('--accent')
        );
      },
      { timeout: 20000 },
    );
    await sleep(1000);
    const file = resolve(OUTPUT, `screenshot-${name}.webp`);
    await tv.screenshot({ path: file, type: 'webp', quality: 85 });
    log(`  saved ${file}`);
  } finally {
    await tv.close();
    await page.bringToFront();
  }
};

const takeShots = async (list, routes) => {
  for (const shot of list) {
    for (const theme of THEMES) {
      for (const size of shot.sizes) {
        await takeShot(shot, theme, size, routes);
      }
    }
  }
};

// The sign-in screens come first, before any music plays: with "Save playlist
// state" off and the app reloaded, no playlist is resumed, so they show the
// default accent colour instead of one taken from album art.
const loginShots = shots.filter(shot => shot.login);
const castShot = shots.find(shot => shot.castReceiver);
const appShots = shots.filter(shot => !shot.login && !shot.castReceiver);

const startWithoutMusic = async () => {
  log('Turning off "Save playlist state" and reloading, so no music plays');
  touched.add('playliststate');
  await setSetting('playliststate', false);
  await page.goto(options.url, { waitUntil: 'domcontentloaded' });
  await waitForApp();
  const state = await audioState();
  if (state.found && !state.paused) {
    throw new Error(`Music is playing (${describe(state)}), stopping`);
  }
};

try {
  if (loginShots.length) {
    await startWithoutMusic();
    await takeShots(loginShots);
  }
  if (appShots.length || castShot) {
    await pickAlbum();
    await startPlayback();
    if (castShot) await takeCastReceiver(castShot);
    const artist = album.replace(/\/album\/[^/]+\/?$/, '');
    const browse = album.replace(
      /^.*\/artist\/([^/]+)\/album\/([^/]+)\/?$/,
      '/browse/$1/$2',
    );
    const search = `/search/${encodeURIComponent(options.artist)}`;
    await takeShots(appShots, { album, artist, browse, search });
  }
  log(`Done: ${count} screenshots saved`);
} catch (error) {
  log(`Failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  if (dropped) await cancelUpload().catch(() => {});
  log('Restoring settings and closing Chrome');
  for (const setting of touched) {
    await setSetting(
      setting,
      original[setting] ?? RESTORE_DEFAULTS[setting] ?? false,
    ).catch(() => {});
  }
  await browser.close();
}
