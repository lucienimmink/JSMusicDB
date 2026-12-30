/**
 * The JSMusicDB Cast receiver: what a Cast device (a Chromecast, a Google TV)
 * shows while node-mp3stream plays music on it. node-mp3stream launches it by
 * its app ID and loads each track as it would on the Default Media Receiver;
 * this page shows the album art, the track and the next one.
 *
 * Built with the site (`pnpm site:build`) into site/cast/. node-mp3stream
 * launches it with CAST_APP_ID; its docs/REMOTE-PLAYBACK.md has the settings.
 */
import { getDominantColorByURL } from '../../src/utils/colour';

/**
 * The parts of the Cast Web Receiver SDK this page uses: the SDK is the
 * global `cast.framework`, which only a namespace describes.
 */
/* eslint-disable @typescript-eslint/no-namespace */
declare namespace cast.framework {
  class CastReceiverContext {
    static getInstance(): CastReceiverContext;
    getPlayerManager(): PlayerManager;
    addCustomMessageListener(
      namespace: string,
      listener: (event: { data: unknown }) => void,
    ): void;
    start(options?: CastReceiverOptions): void;
    setLoggerLevel(level: number): void;
    sendCustomMessage(
      namespace: string,
      senderId: string | undefined,
      data: unknown,
    ): void;
  }
  class CastReceiverOptions {
    customNamespaces?: Record<string, string>;
    skipPlayersLoad?: boolean;
    disableIdleTimeout?: boolean;
  }
  interface MediaInformation {
    metadata?: {
      title?: string;
      artist?: string;
      albumName?: string;
      images?: { url: string }[];
    };
    customData?: unknown;
  }
  interface LoadRequestData {
    media: { contentId?: string; contentUrl?: string; contentType?: string };
  }
  interface PlayerManager {
    setMediaElement(element: HTMLMediaElement): void;
    setMessageInterceptor(
      type: string,
      interceptor: (request: LoadRequestData) => LoadRequestData,
    ): void;
    getMediaInformation(): MediaInformation | null;
    getPlayerState(): string;
    addEventListener(
      type: string | string[],
      listener: (event: {
        type: string;
        detailedErrorCode?: number;
        reason?: string;
        error?: unknown;
      }) => void,
    ): void;
  }
  namespace events {
    const EventType: Record<string, string>;
  }
  namespace messages {
    const MessageType: { LOAD: string };
  }
  namespace system {
    const MessageType: { JSON: string };
  }
  const LoggerLevel: { DEBUG: number; INFO: number };
}
/* eslint-enable @typescript-eslint/no-namespace */

/** node-mp3stream's own messages to this page. */
const NAMESPACE = 'urn:x-cast:org.arielext.jsmusicdb';

/** What node-mp3stream sends with a track, in the media's `customData`. */
interface TrackExtras {
  /** For a track in a cue sheet: where it is in the file, in ms. */
  segment?: { startMs: number; endMs?: number };
  next?: NextTrack;
}

interface NextTrack {
  title: string;
  artist?: string;
}

const $ = <T extends Element>(selector: string) => {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`${selector} is not on the page`);
  return element;
};

const audio = document.createElement('audio');
// on the page: Cast's player on a Google TV refuses one that isn't (error 905)
audio.hidden = true;
document.body.append(audio);
const art = $<HTMLImageElement>('.art img');
const title = $('.title');
const artist = $('.artist');
const album = $('.album');
const progress = $<HTMLElement>('.progress');
const position = $('.position');
const duration = $('.duration');
const next = $<HTMLElement>('.next');
const debug = $<HTMLElement>('.debug');

let segment: TrackExtras['segment'];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const asNext = (value: unknown): NextTrack | undefined =>
  isRecord(value) && typeof value.title === 'string'
    ? {
        title: value.title,
        ...(typeof value.artist === 'string' && { artist: value.artist }),
      }
    : undefined;

const time = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds < 0) return '';
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = String(whole % 60).padStart(2, '0');
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}`
    : `${minutes}:${rest}`;
};

let sending = false;
const log = (line: string) => {
  const item = document.createElement('li');
  item.textContent = `${new Date().toLocaleTimeString()} ${line}`;
  // and to whoever cast to it, to read the log away from the TV; not what
  // Cast logs about sending it, or each line would log another
  if (!sending) {
    sending = true;
    try {
      context.sendCustomMessage(NAMESPACE, undefined, { type: 'log', line });
    } catch {
      // not started yet, or no sender connected
    } finally {
      sending = false;
    }
  }
  const list = debug.querySelector('ol');
  list?.prepend(item);
  while (list && list.children.length > 24) list.lastElementChild?.remove();
};

const showNext = (track: NextTrack | undefined) => {
  next.hidden = !track;
  const name = next.querySelector('span');
  if (name)
    name.textContent = track
      ? [track.title, track.artist].filter(Boolean).join(' · ')
      : '';
};

const showArt = (url: string | undefined) => {
  const root = document.documentElement.style;
  art.hidden = !url;
  if (!url) {
    art.removeAttribute('src');
    root.removeProperty('--art');
    root.removeProperty('--accent');
    return;
  }
  art.src = url;
  root.setProperty('--art', `url("${CSS.escape(url)}")`);
  // the accent from the art; without CORS on the art, the default stays
  getDominantColorByURL(url, ({ r, g, b }) =>
    root.setProperty('--accent', `rgb(${r} ${g} ${b})`),
  );
};

/** The track's names and art, from what node-mp3stream loaded. */
const showMedia = (media: cast.framework.MediaInformation | null) => {
  const metadata = media?.metadata ?? {};
  title.textContent = metadata.title ?? '';
  artist.textContent = metadata.artist ?? '';
  album.textContent = metadata.albumName ?? '';
  showArt(metadata.images?.[0]?.url);
  const extras = (isRecord(media?.customData) ? media.customData : {}) as {
    segment?: unknown;
    next?: unknown;
  };
  segment =
    isRecord(extras.segment) && typeof extras.segment.startMs === 'number'
      ? {
          startMs: extras.segment.startMs,
          ...(typeof extras.segment.endMs === 'number' && {
            endMs: extras.segment.endMs,
          }),
        }
      : undefined;
  showNext(asNext(extras.next));
  showTime();
};

/** The position in the track: in a cue sheet's track, from its start. */
const showTime = () => {
  const start = (segment?.startMs ?? 0) / 1000;
  const end =
    segment?.endMs !== undefined ? segment.endMs / 1000 : audio.duration;
  const length = end - start;
  const at = Math.min(Math.max(audio.currentTime - start, 0), length || 0);
  position.textContent = time(at) || '0:00';
  duration.textContent = time(length);
  progress.style.setProperty(
    '--progress',
    String(length > 0 ? at / length : 0),
  );
};

const STATES: Record<string, string> = {
  PLAYING: 'playing',
  PAUSED: 'paused',
  BUFFERING: 'buffering',
};

const context = cast.framework.CastReceiverContext.getInstance();
const player = context.getPlayerManager();
player.setMediaElement(audio);

const { EventType } = cast.framework.events;
player.addEventListener(
  [
    EventType.PLAYER_LOAD_COMPLETE,
    EventType.PLAYING,
    EventType.PAUSE,
    EventType.BUFFERING,
    EventType.ENDED,
    EventType.MEDIA_FINISHED,
  ],
  event => {
    if (event.type === EventType.PLAYER_LOAD_COMPLETE) {
      showMedia(player.getMediaInformation());
      if (!debug.hidden)
        for (const after of [100, 1500, 4000])
          setTimeout(() => describePage(after), after);
    }
    const state = STATES[player.getPlayerState()];
    document.body.dataset.state =
      state ?? (player.getMediaInformation() ? 'paused' : 'idle');
  },
);
/** What Cast says about an error, such as a player's error code. */
const detail = (error: unknown) => {
  if (error === undefined || error === null) return '';
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message;
  try {
    return JSON.stringify(error).slice(0, 200);
  } catch {
    return String(error);
  }
};
player.addEventListener(EventType.ERROR, event => {
  log(
    [
      `Error ${event.detailedErrorCode ?? ''}`.trim(),
      event.reason,
      detail(event.error),
    ]
      .filter(Boolean)
      .join(': '),
  );
});
// why the audio element refused it, such as an address it may not fetch
audio.addEventListener('error', () => {
  const { error } = audio;
  if (!debug.hidden && error)
    log(`Audio error ${error.code}: ${error.message || 'no message'}`);
});
audio.addEventListener('timeupdate', showTime);
audio.addEventListener('durationchange', showTime);

/**
 * For ReplayGain later: does Web Audio hear the music? Only for music over
 * https: Web Audio hears a file from another site only in CORS mode, and
 * in CORS mode the device refuses http music on this https page (error 905),
 * where it plays it as plain media. Once on, the audio stays in CORS mode.
 */
let metering = false;
const meter = () => {
  if (metering) return;
  metering = true;
  audio.crossOrigin = 'anonymous';
  const audioContext = new AudioContext();
  const analyser = audioContext.createAnalyser();
  audioContext.createMediaElementSource(audio).connect(analyser);
  analyser.connect(audioContext.destination);
  const samples = new Float32Array(analyser.fftSize);
  const level = debug.querySelector('meter');
  const read = () => {
    analyser.getFloatTimeDomainData(samples);
    let peak = 0;
    for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
    if (level) level.value = peak;
    requestAnimationFrame(read);
  };
  read();
  log('Level meter on');
};

/**
 * The Cast framework's own log in the overlay: its warnings and errors, and
 * what it says about loading, such as why it gave up on a track.
 */
const frameworkLog = () => {
  context.setLoggerLevel(cast.framework.LoggerLevel.DEBUG);
  const copy =
    (write: (...args: unknown[]) => void, always: boolean) =>
    (...args: unknown[]) => {
      write(...args);
      const line = args.map(detail).join(' ');
      // not Cast's lines about sending the log on: each would send another
      if (line.includes(NAMESPACE) || line.includes('"type":"log"')) return;
      if (always || /error|fail|load|media|player/i.test(line))
        log(line.slice(0, 300));
    };
  console.error = copy(console.error.bind(console), true);
  console.warn = copy(console.warn.bind(console), true);
  console.info = copy(console.info.bind(console), false);
  console.log = copy(console.log.bind(console), false);
  console.debug = copy(console.debug.bind(console), false);
  log('Cast log on');
};

/**
 * In the debug log: what is on the page besides our own, such as a player
 * screen Cast adds, and what lies on top in the middle of the screen.
 */
const describePage = (after: number) => {
  const ours = new Set(['DIV', 'MAIN', 'ASIDE', 'SCRIPT', 'LINK', 'AUDIO']);
  const others = [...document.body.children]
    .filter(element => !ours.has(element.tagName))
    .map(element => element.tagName.toLowerCase());
  const media = [...document.querySelectorAll('video, audio, iframe')].map(
    element => element.tagName.toLowerCase(),
  );
  const top = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
  log(
    `Page ${after}ms: other elements [${others.join(', ')}], media [${media.join(', ')}], on top ${top?.tagName.toLowerCase()}.${top?.className}`,
  );
};

const showDebug = () => {
  if (!debug.hidden) return;
  debug.hidden = false;
  log('Debug on');
  frameworkLog();
};

player.setMessageInterceptor(
  cast.framework.messages.MessageType.LOAD,
  request => {
    if (debug.hidden) return request;
    const url = request.media.contentUrl ?? request.media.contentId ?? '';
    // the address without its token: where the device fetches the music
    const type = request.media.contentType ?? '';
    log(
      `Load ${url.replace(/[^/]+$/, '…')} ${type} (can play: ${audio.canPlayType(type) || 'no'})`,
    );
    if (url.startsWith('https:')) meter();
    else if (!metering) log('Level meter off: the music comes over http');
    return request;
  },
);

context.addCustomMessageListener(NAMESPACE, ({ data }) => {
  if (!isRecord(data)) return;
  if (data.type === 'next') showNext(asNext(data.next));
  if (data.type === 'debug') showDebug();
});

if (new URLSearchParams(location.search).has('debug')) showDebug();

const options = new cast.framework.CastReceiverOptions();
options.customNamespaces = {
  [NAMESPACE]: cast.framework.system.MessageType.JSON,
};
// audio only: no need for the video players
options.skipPlayersLoad = true;
context.start(options);
