// The same data in every run of screenshots.mjs, so a screenshot only changes
// when the app does: what Last.fm and ListenBrainz know about the account, the
// date and time, and which albums are in the collection. Nothing is sent to
// Last.fm or ListenBrainz either: a run scrobbles nothing.

/** When every page load happens, for the app: 21:00 in TIME_ZONE. */
const NOW = Date.parse('2026-12-19T20:00:00Z');
const TIME_ZONE = 'Europe/Amsterdam';

const MINUTE = 60;
const DAY = 24 * 60 * MINUTE;
const now = NOW / 1000;

// [artist, title, album, minutes ago]
const RECENT = [
  ['Depeche Mode', 'Somebody', 'Some Great Reward', 9],
  ['Nightwish', 'Come Cover Me', 'Wishmaster [Bonus Track]', 14],
  ['Machine Head', 'Beautiful Mourning', 'The Blackening', 19],
  ['Eurythmics', 'Sex Crime (1984)', 'Greatest Hits [UK Bonus Tracks]', 23],
  ['Faun', 'Nimue', 'HEX', 28],
  ['Threshold', 'Unforgiven', 'Dividing Lines', 33],
  ['Rammstein', 'Sonne', 'Mutter', 39],
  ['Sirenia', 'Riddles, Ruins & Revelations', 'Riddles', 44],
  ['Ayreon', 'Everybody Dies', 'The Source', 49],
  ['Nightwish', 'Wishmaster', 'Wishmaster [Bonus Track]', 54],
  ['Depeche Mode', 'Master and Servant', 'Some Great Reward', 59],
  ['Faun', 'Halloween', 'HEX', 64],
];

// Most played in a month; a week has a quarter of it.
const TOP_ARTISTS = [
  ['Faun', 80],
  ['Nightwish', 64],
  ['Rammstein', 57],
  ['Ayreon', 49],
  ['Depeche Mode', 44],
  ['Threshold', 38],
  ['Machine Head', 31],
  ['Sirenia', 27],
  ['Eurythmics', 22],
  ['dArtagnan', 18],
  ['Within Temptation', 14],
  ['Metallica', 11],
];
const TOP_ALBUMS = [
  ['HEX', 'Faun', 54],
  ['The Source', 'Ayreon', 41],
  ['Wishmaster [Bonus Track]', 'Nightwish', 34],
  ['Mutter', 'Rammstein', 29],
  ['Some Great Reward', 'Depeche Mode', 25],
  ['The Blackening', 'Machine Head', 21],
  ['Greatest Hits [UK Bonus Tracks]', 'Eurythmics', 17],
  ['Dividing Lines', 'Threshold', 14],
  ['Death Magnetic', 'Metallica', 11],
  ['Once', 'Nightwish', 8],
  ['Violator', 'Depeche Mode', 6],
];
const TOP_TRACKS = [
  ['Unforgiven', 'Threshold', 17],
  ['Star of Sirrah', 'Ayreon', 15],
  ['Nimue', 'Faun', 14],
  ['Sonne', 'Rammstein', 12],
  ['Come Cover Me', 'Nightwish', 11],
  ['Somebody', 'Depeche Mode', 10],
  ['Beautiful Mourning', 'Machine Head', 9],
  ['Sex Crime (1984)', 'Eurythmics', 7],
  ['Wishmaster', 'Nightwish', 6],
  ['Everybody Dies', 'Ayreon', 5],
  ['Master and Servant', 'Depeche Mode', 4],
];

/**
 * When something was scrobbled in the last 60 days, in Unix seconds: the
 * counts, the timeline and the listening clock all follow from it. Made up,
 * but the same every time: the randomness is seeded.
 */
const scrobbleTimes = () => {
  let seed = 20261219;
  const random = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  // how much is played per UTC hour: afternoons and evenings
  const hours = [
    1, 0, 0, 0, 0, 0, 0, 1, 2, 4, 6, 5, 6, 8, 8, 9, 5, 2, 3, 6, 8, 8, 6, 3,
  ];
  // The periods end now, and the clock runs during a run: without scrobbles
  // in the hour after where they start, the counts stay the same.
  const starts = [7, 14, 30, 60].map(days => now - days * DAY);
  const midnight = now - (now % DAY);
  const times = [];
  for (let day = 60; day >= 0; day--) {
    const busy = 0.3 + random() * (day < 30 ? 1.1 : 0.8);
    hours.forEach((weight, hour) => {
      const plays = Math.round(weight * busy * random() * 1.6);
      for (let i = 0; i < plays; i++) {
        const time =
          midnight - day * DAY + Math.floor((hour + random()) * 60 * MINUTE);
        const atStart = starts.some(
          start => time > start - MINUTE && time < start + 60 * MINUTE,
        );
        if (time < now - MINUTE && !atStart) times.push(time);
      }
    });
  }
  return times.sort((a, b) => b - a);
};

// The devices Play on lists, made up: a Cast TV, two DLNA devices (one
// switched off), the JSMusicDB app on two other devices and the DAC player. The server's own
// devices are left out, so every run shows these.
const CAPABILITIES = {
  play: true,
  pause: true,
  stop: true,
  seek: true,
  volume: true,
  mute: true,
};
const TARGETS = [
  {
    id: 'cast:living-room',
    type: 'cast',
    name: 'Living room TV',
    available: true,
    capabilities: CAPABILITIES,
  },
  {
    id: 'dlna:uuid:kitchen',
    type: 'dlna',
    name: 'Kitchen speaker',
    available: true,
    capabilities: CAPABILITIES,
  },
  {
    id: 'dlna:uuid:bedroom',
    type: 'dlna',
    name: 'Bedroom receiver',
    available: false,
    capabilities: CAPABILITIES,
  },
  {
    id: 'jsmusicdb:deskstudy01',
    type: 'jsmusicdb',
    kind: 'computer',
    name: 'Desktop – study',
    available: true,
    capabilities: { ...CAPABILITIES, volume: false, mute: false },
  },
  {
    id: 'jsmusicdb:androidphone1',
    type: 'jsmusicdb',
    kind: 'phone',
    name: 'Android phone',
    available: true,
    capabilities: { ...CAPABILITIES, volume: false, mute: false },
  },
  {
    id: 'jsmusicdb:dacplayer01',
    type: 'jsmusicdb',
    kind: 'computer',
    name: 'Headphone DAC',
    available: true,
    capabilities: { ...CAPABILITIES, volume: false, mute: false },
    output: { mode: 'exclusive', canSwitch: true },
  },
];

/** Runs in the page, before the app does. */
const mockPage = ({ now, data, album }) => {
  // The installed app: only it plays on another JSMusicDB app and is
  // played on. Its registration with the server is answered below, so no
  // device of the account lists this window.
  const realMatchMedia = window.matchMedia.bind(window);
  window.matchMedia = query =>
    query === '(display-mode: standalone)'
      ? { ...realMatchMedia(query), matches: true, media: query }
      : realMatchMedia(query);

  const started = performance.now();
  const clock = () => Math.floor(now + performance.now() - started);
  window.Date = new Proxy(Date, {
    construct: (target, args, newTarget) =>
      Reflect.construct(target, args.length ? args : [clock()], newTarget),
    apply: target => new target(clock()).toString(),
    get: (target, key) => (key === 'now' ? clock : Reflect.get(target, key)),
  });

  // how much of a track is loaded differs per run: all of it
  Object.defineProperty(HTMLMediaElement.prototype, 'buffered', {
    get() {
      const { duration } = this;
      const length = Number.isFinite(duration) ? 1 : 0;
      return { length, start: () => 0, end: () => duration };
    },
  });
  // what the stereo spectrogram draws, which needs a sound that changes: a
  // drum twice a second, and notes that differ per channel. It makes the left
  // analyser first.
  const sides = new WeakMap();
  let channels = 0;
  const hearMusic = (node, bins, width) => {
    if (!sides.has(node)) sides.set(node, channels++ % 2);
    const side = sides.get(node);
    const time = performance.now() / 1000;
    const drum = Math.exp(-7 * (time % 0.5));
    const cymbal = Math.exp(-16 * ((time + 0.25 * side) % 0.25));
    const note = [0, 3, 7, 10, 7, 3][Math.floor(time * (side ? 2 : 3)) % 6];
    const fade = Math.exp(-2 * ((time * (side ? 2 : 3)) % 1));
    for (let i = 0; i < bins.length; i++) {
      const octave = Math.log2(Math.max(i * width, 20) / 20);
      // the overtones of a note around 220 Hz, each quieter than the last
      const overtone = (i * width) / (220 * 2 ** (note / 12));
      const nearest = Math.max(Math.round(overtone), 1);
      const off = Math.abs(Math.log2(overtone / nearest)) * 24;
      bins[i] = Math.max(
        -72 - 2 * octave,
        -24 - 60 * (1 - drum) - 14 * Math.abs(octave - 1.8),
        -44 - 45 * (1 - cymbal) - 9 * Math.abs(octave - 8.6),
        -26 - 16 * (1 - fade) - 3.5 * nearest - 10 * off ** 2,
      );
    }
  };
  // what the spectrum analyzer draws: the same sound all the time, in dB,
  // louder in the bass and with a peak here and there
  AnalyserNode.prototype.getFloatFrequencyData = function (bins) {
    const width = this.context.sampleRate / this.fftSize;
    if (this.fftSize === 4096) {
      hearMusic(this, bins, width);
      return;
    }
    for (let i = 0; i < bins.length; i++) {
      const octave = Math.log2(Math.max(i * width, 20) / 20);
      bins[i] =
        -32 -
        4 * octave +
        7 * Math.sin(octave * 5) +
        4 * Math.sin(octave * 17 + 1);
    }
  };
  // what the VU meters read: a tone of the same loudness all the time, -2 VU
  // on the left and +1 VU on the right. They make the left analyser first.
  const amplitudes = new WeakMap();
  let meters = 0;
  AnalyserNode.prototype.getFloatTimeDomainData = function (samples) {
    if (!amplitudes.has(this)) {
      const db = meters++ % 2 ? -9 : -12;
      amplitudes.set(this, Math.SQRT2 * 10 ** (db / 20));
    }
    const amplitude = amplitudes.get(this);
    for (let i = 0; i < samples.length; i++) {
      samples[i] = amplitude * Math.sin((2 * Math.PI * i) / 64);
    }
  };

  const json = (body, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });

  const recentTracks = params => {
    const from = Number(params.get('from') ?? 0);
    const to = Number(params.get('to') ?? Infinity);
    const times = data.times.filter(time => time >= from && time < to);
    const limit = Number(params.get('limit'));
    // the history plugin asks for a range, the home page for the latest
    const track = params.has('from')
      ? (limit === 1 ? times.slice(0, 1) : times).map(time => ({
          date: { uts: String(time) },
        }))
      : data.recent.slice(0, limit).map(([artist, name, album, minutes]) => ({
          artist: { name: artist },
          name,
          album: { '#text': album },
          loved: '0',
          date: { uts: String(now / 1000 - minutes * 60) },
        }));
    return {
      recenttracks: {
        track,
        '@attr': { total: String(times.length), totalPages: '1' },
      },
    };
  };

  const top = (params, list, total) => {
    const share = params.get('period') === '7day' ? 4 : 1;
    const item = list.map(entry => {
      const [name, artist] = entry;
      return {
        name,
        ...(entry.length > 2 && { artist: { name: artist } }),
        playcount: String(Math.ceil(entry.at(-1) / share)),
      };
    });
    return { item, '@attr': { total: String(Math.ceil(total / share)) } };
  };
  const named = (key, name, { item, ...rest }) => ({
    [key]: { [name]: item, ...rest },
  });

  const LASTFM = {
    'user.getrecenttracks': recentTracks,
    'user.gettopartists': params =>
      named('topartists', 'artist', top(params, data.artists, 308)),
    'user.gettopalbums': params =>
      named('topalbums', 'album', top(params, data.albums, 412)),
    'user.gettoptracks': params =>
      named('toptracks', 'track', top(params, data.tracks, 1180)),
    'user.getlovedtracks': () => ({ lovedtracks: { track: [] } }),
    'user.getinfo': () => ({
      user: { registered: { unixtime: '1136073600' } },
    }),
    'track.getinfo': () => ({ track: { userloved: '1' } }),
  };

  const lastfm = async (url, init, request) => {
    if (request.method !== 'GET') return json({});
    const method = url.searchParams.get('method')?.toLowerCase() ?? '';
    const answer = LASTFM[method];
    if (answer) return json(answer(url.searchParams));
    // about an artist or album, as for its art: the same for everyone
    if (!/^(user|track)\./.test(method)) return undefined;
    console.warn(`screenshots-mocks: no answer for Last.fm ${method}`);
    return json({ error: 8, message: 'Not mocked' }, 500);
  };

  const listenbrainz = async (url, init, request) => {
    if (request.method !== 'GET') return json({ status: 'ok' });
    if (url.pathname.endsWith('/validate-token')) {
      return json({ code: 200, valid: true, user_name: 'demo' });
    }
    if (url.pathname.endsWith('/listens')) {
      const count = Number(url.searchParams.get('count') ?? 25);
      const listens = data.recent
        .slice(0, count)
        .map(([artist_name, track_name, release_name, minutes]) => ({
          listened_at: now / 1000 - minutes * 60,
          track_metadata: { artist_name, track_name, release_name },
        }));
      return json({ payload: { count: listens.length, listens } });
    }
    // no statistics yet
    if (url.pathname.includes('/stats/')) {
      return new Response(null, { status: 204 });
    }
    return json({});
  };

  // Albums added later are left out, so the collection stays as it was. The
  // album that plays stays in, also when its files were changed since.
  const collection = async response => {
    if (!response.ok) return response;
    const data = await response.json();
    if (data?.version !== 2 || !data.albums) return json(data);
    const playing = album.toLowerCase();
    const albums = {};
    for (const [key, entry] of Object.entries(data.albums)) {
      if (!(entry.modified > now)) albums[key] = entry;
      else if (entry.title?.toLowerCase() === playing) {
        albums[key] = { ...entry, modified: 0 };
      }
    }
    return json({ ...data, albums });
  };

  // Play on: the devices above, and every call to one answered as done. The
  // media a device loads plays at once.
  const playback = async (url, request) => {
    const path = url.pathname;
    if (path.startsWith('/api/playback/clients/')) {
      return new Response(null, { status: 204 });
    }
    if (path === '/api/playback/targets')
      return json({ targets: data.targets });
    const [, id, action] =
      /^\/api\/playback\/targets\/([^/]+)\/([^/]+)$/.exec(path) ?? [];
    if (!id) return new Response(null, { status: 204 });
    const targetId = decodeURIComponent(id);
    if (action === 'media' && request.method === 'PUT') {
      return json({ targetId, mediaId: 'screenshots', state: 'playing' });
    }
    if (action === 'state') return json({ targetId, transport: 'idle' });
    if (action === 'log') return json({ entries: [] });
    return new Response(null, { status: 204 });
  };
  // The event stream without the server's playback events: its own devices
  // would come in with them.
  const withoutPlayback = response => {
    if (!response.ok || !response.body) return response;
    let buffer = '';
    const decoder = new TextDecoder();
    const encoder = new TextEncoder();
    const body = response.body.pipeThrough(
      new TransformStream({
        transform(chunk, controller) {
          buffer += decoder.decode(chunk, { stream: true });
          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() ?? '';
          for (const block of blocks) {
            if (!/^event: ?playback\./m.test(block)) {
              controller.enqueue(encoder.encode(`${block}\n\n`));
            }
          }
        },
      }),
    );
    return new Response(body, {
      status: response.status,
      headers: response.headers,
    });
  };

  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input, location);
    const mock = {
      'ws.audioscrobbler.com': lastfm,
      'api.listenbrainz.org': listenbrainz,
    }[url.hostname];
    if (mock) {
      const method = init?.method ?? (input instanceof Request && input.method);
      window.lastMockedCall = performance.now();
      const answer = await mock(url, init, {
        method: (method || 'GET').toUpperCase(),
      });
      if (answer) return answer;
    }
    if (url.pathname.startsWith('/api/playback/')) {
      const method = init?.method ?? (input instanceof Request && input.method);
      return playback(url, { method: (method || 'GET').toUpperCase() });
    }
    const response = await realFetch(input, init);
    if (url.pathname === '/stream') return withoutPlayback(response);
    return url.pathname.endsWith('/data/node-music.v2.json')
      ? collection(response)
      : response;
  };
};

/** Every page load from now on gets the fixed data, date and time zone. */
export const installMocks = async (page, { album }) => {
  await page.emulateTimezone(TIME_ZONE);
  await page.evaluateOnNewDocument(mockPage, {
    now: NOW,
    album,
    data: {
      recent: RECENT,
      artists: TOP_ARTISTS,
      albums: TOP_ALBUMS,
      tracks: TOP_TRACKS,
      times: scrobbleTimes(),
      targets: TARGETS,
    },
  });
};

/** Milliseconds since the app last asked for mocked data. */
export const sinceMockedCall = page =>
  page.evaluate(() => performance.now() - (window.lastMockedCall ?? -Infinity));

/** Forgets the listens the app cached, real or from older mocks. */
export const clearCachedListens = page =>
  page.evaluate(
    () =>
      new Promise((done, fail) => {
        const request = indexedDB.open('keyval-store');
        request.onerror = () => fail(request.error);
        request.onsuccess = () => {
          const transaction = request.result.transaction('keyval', 'readwrite');
          const store = transaction.objectStore('keyval');
          store.delete('recentlyplayed');
          transaction.oncomplete = () => done();
          transaction.onerror = () => fail(transaction.error);
        };
      }),
  );
