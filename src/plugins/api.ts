/**
 * The plugin API: what a plugin's `activate(host)` gets. It is a narrow,
 * versioned facade over the app's services. Every payload is a plain object
 * copied for the plugin, never one of the app's live objects, so the API
 * could also be carried over `postMessage` later (see docs/PLUGINS-PLAN.md,
 * Trust and security).
 *
 * Renaming or removing anything here is a breaking change for plugins: it
 * needs a new major PLUGIN_API_VERSION. Adding is a minor change.
 */
import type {
  PluginManifest,
  PluginSetting,
} from '../api/node-mp3stream/index.js';

export type { PluginManifest, PluginSetting };

/**
 * The version of this API. A plugin's `jsmusicdb` range is checked against
 * it; a plugin whose range does not include it is not loaded.
 */
export const PLUGIN_API_VERSION = '4.7.0';

export interface PluginTrack {
  id: string;
  title: string;
  /** The track's own artist. */
  artist: string;
  /** The artist of its album. */
  albumArtist: string;
  album: string;
  year?: number;
  number: number;
  disc: number;
  /** In seconds. */
  duration: number;
  /** The file's type: mp3, flac, m4a and so on. */
  type: string;
  /** The file's path in the library, relative to the server's music path. */
  file: string;
  /** The album's MusicBrainz id, when the library has one. */
  mbid?: string;
  /** The track's page in the app. */
  path: string;
}

export interface PluginArtist {
  name: string;
  /** Number of albums. */
  albums: number;
  mbid?: string;
  /** The artist's page in the app. */
  path: string;
}

export interface PluginAlbum {
  name: string;
  artist: string;
  year?: number;
  /** Number of tracks. */
  tracks: number;
  mbid?: string;
  /** The album's page in the app. */
  path: string;
}

export type PlaybackState = 'playing' | 'paused' | 'stopped';

export interface LifecycleEvents {
  /** The plugin is active and the app is ready. */
  ready: Record<string, never>;
  /** An account was signed in to, skipped, unlinked or signed out of. */
  'account-change': { account: 'mp3stream' | 'lastfm' | 'listenbrainz' };
  /** The app was hidden or shown again. */
  'visibility-change': { visible: boolean };
  /** The colour scheme the app shows in. */
  'theme-change': { theme: 'light' | 'dark' };
  /** The app went to another page. */
  navigate: { path: string };
  /** The collection was loaded again. */
  'library-refresh': Record<string, never>;
  /** The server is scanning the collection. */
  'scan-progress': Record<string, never>;
  /** The server finished scanning the collection. */
  'scan-finished': Record<string, never>;
}

export interface PlayerEvents {
  /** Another track started. */
  'track-change': { track: PluginTrack };
  'playback-state': { state: PlaybackState };
  /** A new playlist was loaded. */
  'playlist-loaded': Record<string, never>;
  /** The track was scrobbled to Last.fm and/or ListenBrainz. */
  scrobble: { track: PluginTrack; loved: boolean; listenedAt: number };
  /** The playback position, at most once a second. In seconds. */
  progress: { position: number; duration: number };
}

/** Listening, as on the app's own services. Returns a function to stop. */
export type On<M> = <K extends keyof M & string>(
  type: K,
  listener: (detail: M[K]) => void,
  options?: { signal?: AbortSignal },
) => () => void;

export interface PluginPlayer {
  on: On<PlayerEvents>;
  readonly state: PlaybackState;
  currentTrack(): PluginTrack | undefined;
  /** The position of the playing track, in seconds. */
  currentTime(): number;
  play(): void;
  pause(): void;
  togglePlayPause(): void;
  previous(): void;
  next(): void;
  /** Moves to `seconds` in the playing track. */
  seek(seconds: number): void;
  /** Plays these tracks, by id, from `start`. Unknown ids are left out. */
  playTracks(
    ids: string[],
    options?: { start?: number; name?: string },
  ): Promise<void>;
  /** Adds these tracks, by id, to the end of the playlist. */
  queueTracks(ids: string[]): Promise<void>;
}

export interface PluginLibrary {
  search(query: string): Promise<{
    artists: PluginArtist[];
    albums: PluginAlbum[];
    tracks: PluginTrack[];
  }>;
  artists(): Promise<PluginArtist[]>;
  artist(name: string): Promise<PluginArtist | undefined>;
  albums(artist?: string): Promise<PluginAlbum[]>;
  album(artist: string, name: string): Promise<PluginAlbum | undefined>;
  tracks(artist: string, album: string): Promise<PluginTrack[]>;
  track(id: string): Promise<PluginTrack | undefined>;
}

export interface PluginPage {
  /** The custom element of the page. Its name starts with `{id}-`. */
  element: string;
  /** Loads the module that defines the element, the first time it is shown. */
  load?: () => Promise<unknown>;
}

/**
 * Renders a home panel into `container`. `signal` aborts when the panel is
 * taken off the page; render again the next time.
 */
export type PanelRenderer = (
  container: HTMLElement,
  signal: AbortSignal,
) => void | Promise<void>;

export interface PluginAction {
  /** Called with the playing track when the button is chosen. */
  run(track: PluginTrack | undefined): void | Promise<void>;
}

export type SettingValue = boolean | number | string;

export interface PluginSettings {
  get<T extends SettingValue = SettingValue>(key: string): T | undefined;
  all(): Record<string, SettingValue>;
  set(key: string, value: SettingValue): Promise<void>;
  on: On<{ change: { key: string; value: SettingValue } }>;
}

export interface PluginStorage {
  get<T = unknown>(key: string): Promise<T | undefined>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
  keys(): Promise<string[]>;
  clear(): Promise<void>;
}

export interface PluginStyles {
  buttons: CSSStyleSheet;
  forms: CSSStyleSheet;
  boxedList: CSSStyleSheet;
  container: CSSStyleSheet;
  headers: CSSStyleSheet;
  smallMuted: CSSStyleSheet;
}

export interface PluginHost {
  readonly apiVersion: string;
  /** A copy of the plugin's manifest. */
  readonly plugin: PluginManifest;
  /** Aborts when the plugin is turned off, updated or removed. */
  readonly signal: AbortSignal;
  /** The URL of a file in the plugin, such as its icon. */
  assetUrl(path: string): string;
  on: On<LifecycleEvents>;
  player: PluginPlayer;
  library: PluginLibrary;
  navigation: {
    navigate(path: string): void;
    readonly route: string;
  };
  /** The plugin's pages, under `/plugins/{id}`. Only paths in the manifest. */
  pages: { define(path: string, page: PluginPage): void };
  /** Panels on the home page. Only ids in the manifest. */
  homePanels: { define(id: string, render: PanelRenderer): void };
  /** Buttons on Now playing. Only ids in the manifest. */
  nowPlayingActions: {
    define(id: string, action: PluginAction): void;
    /** Hides or shows the button, such as when there is nothing to show. */
    setHidden(id: string, hidden: boolean): void;
  };
  /** The values of the settings in the manifest. */
  settings: PluginSettings;
  /** A key-value store of the plugin's own. */
  storage: PluginStorage;
  /** A short message at the bottom of the window. */
  notify(message: string): void;
  /** The app's shared stylesheets, to adopt in a shadow root. */
  styles: PluginStyles;
  /** The app's own Lit, so plugins do not ship a copy. */
  lit: typeof import('./lit-exports.js');
  /**
   * node-mp3stream: `fetch(path)` for a path on the signed-in server, such
   * as `/api/plugins`. The host adds the sign-in; plugins never see it.
   */
  server: { fetch(path: string, init?: RequestInit): Promise<Response> };
}

/** What a plugin's entry module exports. */
export interface PluginModule {
  activate(host: PluginHost): void | Promise<void>;
  deactivate?(): void | Promise<void>;
}
