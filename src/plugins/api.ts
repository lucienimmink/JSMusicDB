/**
 * The plugin API: what a plugin's `activate(host)` gets. It is a narrow,
 * versioned facade over the app's services. Every payload is a plain object
 * copied for the plugin, never one of the app's live objects, so the API
 * could also be carried over `postMessage` later, to a sandbox.
 *
 * Renaming or removing anything here is a breaking change for plugins: it
 * needs a new major version of JSMusicDB. Adding is a minor change.
 */
import { version } from '../../package.json';
import type {
  PluginManifest,
  PluginSetting,
} from '../api/node-mp3stream/index.js';

export type { PluginManifest, PluginSetting };

/**
 * The version of this API: always the app's own version, so a release that
 * changes the API is the release plugins name. A plugin's `jsmusicdb` range
 * is checked against it; a plugin whose range does not include it is not
 * loaded.
 */
export const PLUGIN_API_VERSION: string =
  (import.meta.env.PACKAGE_VERSION as string | undefined) || version;

export interface PluginTrack {
  /**
   * 16 hex characters since API 5.0. `library.track` still finds a track by
   * an id saved before, and gives it back with the new id.
   */
  id: string;
  title: string;
  /** The track's artist as shown, such as "A feat. B". */
  artist: string;
  /** The names of the track's artists, in order. Since API 5.0. */
  artists: string[];
  /** The album's artist as shown, such as "A & B". */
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
  /** The track's MusicBrainz release track id, when known. Since API 5.0. */
  trackMbid?: string;
  /** The track's page in the app; empty for a dropped file that is not in
   *  the collection, which has none. */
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
  /** The playing track went to another position, in seconds. */
  seek: { position: number };
  /**
   * The music plays on another device now, or on this one again
   * (`undefined`). Since API 5.2.
   */
  'target-change': { target: PluginTarget | undefined };
  /** The player shows other art (`player.art`). Since API 5.17. */
  'art-change': { art: string | undefined };
}

/**
 * A device on the network that the music plays on: a TV, speaker, receiver,
 * or (since API 5.2, `jsmusicdb`) the JSMusicDB app on another device.
 */
export interface PluginTarget {
  id: string;
  /** As the device calls itself, such as "Living room". */
  name: string;
  type: 'dlna' | 'cast' | 'jsmusicdb';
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
  /**
   * The position of the playing track, in seconds: where the audio is now,
   * not where the last `progress` was.
   */
  currentTime(): number;
  /**
   * The device the music plays on, or `undefined` when it plays on this one.
   * Since API 5.2.
   */
  readonly target: PluginTarget | undefined;
  /**
   * The address of the art the player shows, small, or `undefined` without any.
   * With another track it is that of the last one until the app has found the
   * art: `art-change` says so. Since API 5.17.
   */
  readonly art: string | undefined;
  play(): void;
  pause(): void;
  togglePlayPause(): void;
  previous(): void;
  next(): void;
  /** Moves to `seconds` in the playing track. */
  seek(seconds: number): void;
  /**
   * Shows the app's own seek bar in `element`, as the skin has it, with what
   * has loaded. It glides along and seeks by itself, until the signal aborts
   * or the plugin stops. Since API 5.17.
   */
  showSeekBar(element: HTMLElement, options?: { signal?: AbortSignal }): void;
  /**
   * Shows the playing art in `element`, blurred, as behind Now playing. Only
   * with a skin that has frosted glass; it stays empty with others. It covers
   * the closest positioned element, and follows the music until the signal
   * aborts or the plugin stops. Since API 5.17.
   */
  showBackdrop(element: HTMLElement, options?: { signal?: AbortSignal }): void;
  /**
   * Plays these tracks, by id, from `start`. Unknown ids are left out.
   * `continueWith` is the id of one of the plugin's own queue providers: that
   * one picks what follows, whatever the user chose in Preferences. Since API
   * 5.17.
   */
  playTracks(
    ids: string[],
    options?: { start?: number; name?: string; continueWith?: string },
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
  /** The tracks of an album; without arguments, since API 5.17, all of them. */
  tracks(artist?: string, album?: string): Promise<PluginTrack[]>;
  track(id: string): Promise<PluginTrack | undefined>;
  /**
   * Finds many at once, by name as the collection matches names. Each answer
   * is at the place of its question: a PluginTrack for one with a `track`,
   * else a PluginAlbum for one with an `album`, else a PluginArtist, and
   * undefined for what is not there. A track is also found as a guest on a
   * compilation, and without its accents, punctuation or a suffix such as
   * "(Remastered)"; its `album` picks between several.
   */
  match(
    queries: readonly LibraryQuery[],
  ): Promise<(PluginArtist | PluginAlbum | PluginTrack | undefined)[]>;
}

export interface PluginPage {
  /**
   * The custom element of the page. Its name starts with `{id}-`. When the
   * page's path in the manifest is a pattern, such as `/{:period}?`, the app
   * sets the element's `params` property, such as `{ period: 'month' }`: first
   * before the element shows, and again each time the address changes.
   */
  element: string;
  /** Loads the module that defines the element, the first time it is shown. */
  load?: () => Promise<unknown>;
}

/**
 * Renders a home panel, or an overlay on Now playing, into `container`.
 * `signal` aborts when it is taken off the page; render again the next time.
 */
export type PanelRenderer = (
  container: HTMLElement,
  signal: AbortSignal,
) => void | Promise<void>;

/** What a plugin's art source is asked for: an album, or an artist. */
export interface PluginArtQuery {
  artist: string;
  /** Left out for an artist's photo. */
  album?: string;
  /** The MusicBrainz id of the album's release, or of the artist. */
  mbid?: string;
  /** Aborts when nobody waits for it any more, or it takes too long. */
  signal: AbortSignal;
}

/** A place to find art, asked before the app looks itself. */
export interface PluginArtSource {
  /** Its name, for messages. */
  title: string;
  /**
   * The https address of the art, or nothing when it has none. Cloudinary
   * gets it and makes it to size. With `direct`, it shows from its own
   * address: the server must allow that (CORS), and `{size}` in the address
   * becomes the pixels wanted.
   */
  find(
    query: PluginArtQuery,
  ): PluginArt | string | undefined | Promise<PluginArt | string | undefined>;
}

export interface PluginArt {
  url: string;
  direct?: boolean;
}

/** A panel on the page of an artist, under the albums. */
export interface PluginArtistPanel {
  /** Its heading. */
  title: string;
  /**
   * Draws into `container`, once for each artist that is opened; `signal`
   * aborts when the panel goes. One that stays empty takes no room.
   */
  render(
    container: HTMLElement,
    signal: AbortSignal,
    artist: PluginArtist,
  ): void | Promise<void>;
}

/** The playlist that ends, for a queue provider to follow. */
export interface PluginQueue {
  name: string;
  /** All its tracks, in order. */
  tracks: PluginTrack[];
  /** How many tracks the user wants in a generated playlist. */
  max: number;
  /** Aborts when it takes too long. */
  signal: AbortSignal;
}

/** What follows a playlist, of a queue provider. */
export interface PluginQueueAnswer {
  name?: string;
  tracks: readonly string[];
  /** How often the user played them, by track id: shown with each. */
  plays?: Readonly<Record<string, number>>;
}

/** Picks the music that follows once a playlist ends. */
export interface PluginQueueProvider {
  /** Its name in Preferences › Playback. */
  title: string;
  /**
   * Called while the last track plays. Track ids, in order; unknown ones are
   * left out. Without any, or when it fails, the app goes on by itself.
   */
  next(queue: PluginQueue): PluginQueueAnswer | Promise<PluginQueueAnswer>;
}

/** How to look at the audio (PluginVisualizer.analyser). */
export interface PluginAnalyserOptions {
  /** How many samples to look at: a power of 2, 32 to 32768; default 2048. */
  fftSize?: number;
  /** How much frequencies() keeps of the last time, 0 to 1; default 0.8. */
  smoothing?: number;
  /** One channel, or both together; default `mix`. A mono track is in both. */
  channel?: 'mix' | 'left' | 'right';
}

/**
 * Reads the audio that plays, before ReplayGain, the equalizer and the
 * balance. Both give the same array each time, with new values.
 */
export interface PluginAnalyser {
  readonly fftSize: number;
  /**
   * The level of each of fftSize / 2 frequencies, in dB; -Infinity for
   * silence. The nth is at n × sampleRate / fftSize Hz.
   */
  frequencies(): Float32Array;
  /** The last fftSize samples, from -1 to 1. */
  samples(): Float32Array;
}

export interface VisualizerAnimation {
  /**
   * Called before the first frame, and again when the size or the app's
   * colours changed: the place to read them, as for a canvas.
   */
  style?(): void;
  /**
   * Draws a frame, at most 60 times a second. `now` is in ms. Returns whether
   * anything still moves: once the music is paused and this is false, it is
   * not called until the music plays again.
   */
  draw(now: number): boolean;
}

/** A look for the whole app. */
export interface PluginSkin {
  /** Its name in Preferences. */
  title: string;
  /**
   * A `.css` file in the plugin, such as `skin.css`, that gives the app's
   * custom properties other values.
   */
  stylesheet: string;
  /**
   * It has frosted glass (`--frosted-glass: 1`): Preferences lists it with
   * the modern skins, and others with the classic ones. Since API 5.9.
   */
  modern?: boolean;
}

/**
 * A look that follows something else, such as the system: it shows another
 * skin. Define it again to switch to another one. Since API 5.9.
 */
export interface PluginSkinReference {
  /** Its name in Preferences. */
  title: string;
  /**
   * The skin to show, or null for the app's own look. When its plugin is not
   * there or turned off, the app shows its own look and says so in a toast.
   */
  uses: {
    /** `{plugin}/{skin}`, such as `aqua/aqua`: a skin with a stylesheet. */
    key: string;
    /** Its name, for that toast. */
    name: string;
  } | null;
}

/** What a visualizer draws with. */
export interface PluginVisualizer {
  /** Aborts when the visualizer is taken off the page. */
  readonly signal: AbortSignal;
  /** Of the playing track, in Hz. Another one renders the visualizer anew. */
  readonly sampleRate: number;
  analyser(options?: PluginAnalyserOptions): PluginAnalyser;
  /** Starts drawing, in place of an animation from before. */
  animate(animation: VisualizerAnimation): void;
}

/** Renders a visualizer on Now playing into `container`. */
export type VisualizerRenderer = (
  container: HTMLElement,
  visualizer: PluginVisualizer,
) => void | Promise<void>;

/** A playlist that a playlist source shows (PluginPlaylistSource.show). */
export interface PluginPlaylist {
  name: string;
  /** Track ids, in order. Unknown ids are left out. */
  tracks: readonly string[];
  /** How often the user played them, by track id: shown with each. Since API 5.17. */
  plays?: Readonly<Record<string, number>>;
  /**
   * The id of one of the plugin's own queue providers: that one picks what
   * follows, whatever the user chose in Preferences. Since API 5.17.
   */
  continueWith?: string;
}

/** What a playlist source draws with, on the playlists page. */
export interface PluginPlaylistSource {
  /** Aborts when the user goes to another playlist, or the plugin stops. */
  readonly signal: AbortSignal;
  /** How many tracks the user wants in a generated playlist. Since API 5.17. */
  readonly max: number;
  /**
   * Shows these tracks under what the source drew, as the page shows its
   * own playlists: a click on one plays the playlist from there. Without any
   * that are in the collection, it shows none. Resolves with how many of the
   * tracks are in the collection.
   */
  show(playlist: PluginPlaylist): Promise<number>;
}

/**
 * Renders a playlist source into `container`, each time the user chooses
 * it on the playlists page.
 */
export type PlaylistSourceRenderer = (
  container: HTMLElement,
  source: PluginPlaylistSource,
) => void | Promise<void>;

/** A link at the end of a home panel's heading, to more of the same. */
export interface HomePanelLink {
  /** A path in the app, such as `/plugins/history`. */
  path: string;
  title: string;
}

/** Looks up an artist, an album (`album`) or a track (`track`) by name. */
export interface LibraryQuery {
  artist: string;
  album?: string;
  track?: string;
}

export interface PluginAction {
  /** Called with the playing track when the button is chosen. */
  run(track: PluginTrack | undefined): void | Promise<void>;
}

/**
 * A button on the artist page (`artistActions`, with a PluginArtist) or the
 * album page (`albumActions`, with a PluginAlbum).
 */
export interface PluginPageAction<T> {
  /**
   * Whether to show the button for this artist or album; true when left
   * out. Called each time the page shows another one, and the button only
   * shows once it answers true. `signal` aborts when the page moves on, so
   * a slow answer for the last artist never shows a button for the next.
   */
  available?(subject: T, signal: AbortSignal): boolean | Promise<boolean>;
  /** Called with the page's artist or album when the button is chosen. */
  run(subject: T): void | Promise<void>;
}

export interface PluginPageActions<T> {
  define(id: string, action: PluginPageAction<T>): void;
  /** Hides or shows the button on every page, such as from a setting. */
  setHidden(id: string, hidden: boolean): void;
}

export interface PluginDialogOptions {
  /** The title in the dialog's header bar. */
  title: string;
  /**
   * Renders the content into `container`, which is in the dialog's shadow
   * root. `signal` aborts when the dialog closes.
   */
  render(container: HTMLElement, signal: AbortSignal): void | Promise<void>;
  /** Stylesheets for the content, next to `host.styles`. */
  styles?: CSSStyleSheet[];
  /** The language of the content, such as `en`, for screen readers. */
  lang?: string;
}

export interface PluginDialog {
  close(): void;
  /** Aborts when the dialog closes, however it closes. */
  readonly signal: AbortSignal;
}

export interface PluginWindowOptions {
  /** The title of the window. */
  title: string;
  /**
   * How large it opens the first time, in CSS pixels, both or neither. The
   * browser can keep to the size the user gave it.
   */
  width?: number;
  height?: number;
  /**
   * Renders the content into `container`, which fills the window and is in a
   * shadow root there. `signal` aborts when the window closes. It is another
   * document: use `container.ownerDocument`, and no elements of the app.
   */
  render(container: HTMLElement, signal: AbortSignal): void | Promise<void>;
  /** Stylesheets for the content, next to those of the app. */
  styles?: CSSStyleSheet[];
  /** The language of the content, such as `en`, for screen readers. */
  lang?: string;
}

export interface PluginWindow {
  close(): void;
  /** Aborts when the window closes, however it closes. */
  readonly signal: AbortSignal;
}

export type SettingValue = boolean | number | string;

export interface PluginSettings {
  get<T extends SettingValue = SettingValue>(key: string): T | undefined;
  all(): Record<string, SettingValue>;
  set(key: string, value: SettingValue): Promise<void>;
  on: On<{ change: { key: string; value: SettingValue } }>;
  /**
   * Hides or shows a setting's row in Preferences, such as a switch for an
   * account that is not linked. A hidden setting keeps its value.
   */
  setHidden(key: string, hidden: boolean): void;
}

/** The services the app scrobbles to. */
export type ScrobbleService = 'lastfm' | 'listenbrainz';

/** A play that counted, at the moment the app scrobbles it. */
export interface PluginScrobble {
  track: PluginTrack;
  /** When it counted, in seconds since the epoch: what both services get. */
  scrobbledAt: number;
}

/**
 * Holds scrobbles back from the app (host.scrobbling.holdBack). Only one
 * plugin at a time may hold scrobbles back.
 */
export interface ScrobbleHolder {
  /**
   * Which of the linked services to hold this scrobble back from. Called
   * as the app scrobbles, so it must answer at once; an empty list lets
   * the app send it as usual.
   */
  services(scrobble: PluginScrobble): ScrobbleService[];
  /**
   * Keeps the scrobble, for the services held back. When it throws or
   * rejects, the app sends the scrobble to them after all, so a play is
   * never lost.
   */
  hold(
    scrobble: PluginScrobble,
    services: ScrobbleService[],
  ): void | Promise<void>;
}

/** A scrobble for host.lastfm.scrobble(). */
export interface LastfmScrobble {
  artist: string;
  track: string;
  album?: string;
  /** In seconds since the epoch. Last.fm ignores those over 14 days old. */
  timestamp: number;
  /** In seconds. */
  duration?: number;
}

/** A listen for host.listenbrainz.submit(). */
export interface ListenBrainzListen {
  artist: string;
  track: string;
  album?: string;
  /** In seconds since the epoch. */
  listenedAt: number;
  /** In milliseconds. */
  durationMs?: number;
}

/** A band of the equalizer, as Preferences › Playback › Equalizer has it. */
export interface PluginEqBand {
  type:
    | 'peak'
    | 'low-shelf'
    | 'high-shelf'
    | 'low-pass'
    | 'high-pass'
    | 'band-pass'
    | 'notch'
    | 'all-pass';
  /** In Hz, 10 to 24000. */
  frequency: number;
  /** 0.1 to 30. Shelves: Q at the shelf's midpoint, as Equalizer APO's LSC. */
  q: number;
  /** In dB, -30 to 30. Only peaks and shelves use it. */
  gain: number;
  enabled: boolean;
}

/** An equalizer preset. */
export interface PluginEqPreset {
  id: string;
  name: string;
  /** The preamp follows the bands: minus the curve's highest point. */
  autoPreamp: boolean;
  /** In dB, -30 to 0, when not automatic. */
  preamp: number;
  bands: PluginEqBand[];
  /** Where it was imported from, such as AutoEQ. */
  source?: string;
  /** The id of the plugin that saved it; the user's own have none. */
  owner?: string;
}

/** Equalizer APO or AutoEQ text, read as the app's own import does. */
export interface PluginParsedEq {
  /** From the file name, without AutoEQ's "ParametricEQ". */
  name: string;
  /** In dB, or undefined when the text has none. */
  preamp: number | undefined;
  bands: PluginEqBand[];
  /** What was left out or changed, in sentences for the user. */
  notes: string[];
}

/**
 * The parametric equalizer (host.equalizer). Reading needs the permission
 * `equalizer:read` in plugin.json, changing it `equalizer:write`. Every
 * value is brought within the limits. A plugin changes and deletes only the
 * presets it saved itself. The balance is not part of it.
 */
export interface PluginEqualizer {
  readonly enabled: boolean;
  setEnabled(enabled: boolean): Promise<void>;
  /** All presets, as copies; Flat first. */
  presets(): PluginEqPreset[];
  /** The preset that plays when the equalizer is on. */
  active(): PluginEqPreset;
  activate(id: string): Promise<void>;
  /**
   * Adds one of this plugin's presets, or replaces it when `id` is one of
   * them. Resolves with its id. A name that is taken gets a number.
   */
  savePreset(
    preset: Omit<PluginEqPreset, 'id' | 'owner'> & { id?: string },
  ): Promise<string>;
  /** Deletes one of this plugin's presets; Flat plays when it was active. */
  deletePreset(id: string): Promise<void>;
  /** Reads Equalizer APO or AutoEQ text; throws when it has no filters. */
  parse(text: string, filename?: string): PluginParsedEq;
  on: On<{ change: { enabled: boolean; active: PluginEqPreset } }>;
}

/** The volume where the music plays (`PluginVolume`). */
export interface PluginVolumeState {
  available: boolean;
  canMute: boolean;
  level: number | undefined;
  muted: boolean;
}

/**
 * The volume where the music plays: on this device, or on the one it plays on
 * (`player.target`). On this device it is the plugin's: it starts at 1, the
 * app does not keep it, and it is 1 again once the plugin stops. Since API
 * 5.9.
 */
export interface PluginVolume {
  /**
   * Whether it can be changed: not on a TV that leaves it to its own remote,
   * nor on another JSMusicDB.
   */
  readonly available: boolean;
  readonly canMute: boolean;
  /** From 0 to 1; undefined while another device has not said. */
  readonly level: number | undefined;
  readonly muted: boolean;
  /** Rejects when it cannot be changed. */
  setLevel(level: number): Promise<void>;
  setMuted(muted: boolean): Promise<void>;
  /** Also when the music goes to another device, or that one changes it. */
  on: On<{ change: PluginVolumeState }>;
}

/** A plugin's page in Preferences › Plugins (`settingsPages`). */
export interface PluginSettingsPage {
  /** The custom element of the page. Its name starts with `{id}-`. */
  element: string;
  /** Loads the module that defines the element, the first time it is shown. */
  load?: () => Promise<unknown>;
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
  /** `.section`: content under a heading, inset like the app's cards. */
  layout: CSSStyleSheet;
  /** `.toggle-group`: a row of linked buttons or links. */
  toggleGroup: CSSStyleSheet;
  /** `.tag`: a small pill with a short fact about an item. */
  tag: CSSStyleSheet;
  /** `.status-page`: an icon or spinner, a title and a description. */
  statusPage: CSSStyleSheet;
  /** `.page-title`: the title of a page, which phones have in the header. */
  pageTitle: CSSStyleSheet;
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
  homePanels: {
    define(
      id: string,
      render: PanelRenderer,
      options?: { link?: HomePanelLink },
    ): void;
    /** Hides or shows the panel, heading and all, such as from a setting. */
    setHidden(id: string, hidden: boolean): void;
  };
  /** Buttons on Now playing. Only ids in the manifest. */
  nowPlayingActions: {
    define(id: string, action: PluginAction): void;
    /** Hides or shows the button, such as when there is nothing to show. */
    setHidden(id: string, hidden: boolean): void;
  };
  /**
   * What other plugins add to Now playing, for a plugin that shows the player
   * somewhere else, such as in a floating window. Since API 5.17.
   */
  nowPlayingMenu: {
    /**
     * Shows it in `container`: a button for one thing, a menu for more, and
     * nothing without any. Small overlays (`onTop`) open at the button, and the
     * dialogs and messages of those plugins show in the window it is in. For
     * the large overlays you need room: `onOverlay` tells which one the user
     * chose, or `undefined` for none, to show with `nowPlayingOverlays.show()`.
     * Without it they are left out. `overlay` is the one that shows at first.
     */
    show(
      container: HTMLElement,
      options?: {
        signal?: AbortSignal;
        overlay?: string;
        onOverlay?: (key: string | undefined) => void;
      },
    ): {
      /**
       * For a `contextmenu` event: opens the menu at the pointer in place of the
       * browser's own, which only Shift still gives.
       */
      open(event: MouseEvent): void;
    };
  };
  /**
   * Overlays over the art on Now playing, such as lyrics. The app draws the
   * button that shows and hides each, on Now playing and on the player bar,
   * and remembers which one is open. It also draws the panel around it:
   * `data-message` on the element you draw makes that as small as a message.
   * Only ids in the manifest.
   */
  nowPlayingOverlays: {
    /**
     * `render` is called each time the overlay opens. With `onTop`, a small
     * panel, such as a control, that opens over another overlay instead of
     * in place of it. `onTop` since API 5.9.
     */
    define(
      id: string,
      render: PanelRenderer,
      options?: { onTop?: boolean },
    ): void;
    /** Hides or shows the overlay with its buttons. */
    setHidden(id: string, hidden: boolean): void;
    /**
     * The overlays that can show now, of all plugins, without the small ones
     * (`onTop`). `icon` is an address. Since API 5.17.
     */
    list(): { key: string; title: string; icon?: string }[];
    /** Tells when `list()` may have changed. Since API 5.17. */
    on(
      type: 'change',
      listener: () => void,
      options?: { signal?: AbortSignal },
    ): void;
    /**
     * Shows one of `list()` in an element of yours with a height: in a floating
     * window, for instance. What shows on Now playing stays as it is. It goes
     * away when `signal` aborts or the plugin stops. Since API 5.17.
     */
    show(
      key: string,
      container: HTMLElement,
      options?: { signal?: AbortSignal },
    ): void;
  };
  /**
   * Visualizers: what moves to the music behind the art on Now playing, on
   * wide screens. One shows at a time; the user chooses in Preferences when
   * there are more. Only ids in the manifest.
   */
  nowPlayingVisualizers: {
    /** `render` is called each time the visualizer shows. */
    define(id: string, render: VisualizerRenderer): void;
    /**
     * Shows the visualizer the user chose, of whichever plugin it is, in an
     * element of yours with a size: in a floating window, for instance. It
     * stays empty without one, and follows the choice until `signal` aborts or
     * the plugin stops. Since API 5.17.
     */
    show(
      container: HTMLElement,
      options?: { signal?: AbortSignal },
    ): Promise<void>;
  };
  /**
   * Entries in the sidebar of the playlists page, such as a way to make a
   * playlist. The app draws the entry and the heading; the source draws
   * the rest and shows the playlist it made. Only ids in the manifest.
   */
  playlistSources: {
    /** `render` is called each time the user chooses the entry. */
    define(id: string, render: PlaylistSourceRenderer): void;
    /** Hides or shows the entry. */
    setHidden(id: string, hidden: boolean): void;
  };
  /** Buttons on the artist page. Only ids in the manifest. */
  artistActions: PluginPageActions<PluginArtist>;
  /** Buttons on the album page. Only ids in the manifest. */
  albumActions: PluginPageActions<PluginAlbum>;
  /**
   * Items in the menu of a track, in every list, for tracks in the
   * collection. `available` is asked each time the menu opens. Only ids in the
   * manifest. Since API 5.17.
   */
  trackActions: PluginPageActions<PluginTrack>;
  /**
   * Places to find album art and artist photos, asked in turn before the app
   * looks itself. Art that is found is kept: _Clear album art_ in Preferences
   * has it looked up again. Needs `art:provide` in
   * `permissions`. Since API 5.17.
   */
  artSources: { define(id: string, source: PluginArtSource): void };
  /**
   * Panels on the page of an artist, under the albums. Needs
   * `panels:provide` in `permissions`. Since API 5.17.
   */
  artistPanels: { define(id: string, panel: PluginArtistPanel): void };
  /**
   * What can follow once a playlist ends, for the user to choose from in
   * Preferences › Playback. Needs `queue:provide` in
   * `permissions`. Since API 5.17.
   */
  queueProviders: { define(id: string, provider: PluginQueueProvider): void };
  /**
   * The app's own dialog, with a header bar and a close button. It closes
   * on Escape, a click outside, going to another page, and when the plugin
   * stops. One at a time: opening another closes the first.
   */
  dialog: { open(options: PluginDialogOptions): PluginDialog };
  /**
   * A window that floats over other apps, in the look of the app. Chrome, Edge
   * and Firefox on a computer have it: `available` says so. It opens only right
   * after a click, one at a time for the whole app, and closes with the app and
   * when the plugin stops. Since API 5.17.
   */
  floatingWindow: {
    readonly available: boolean;
    open(options: PluginWindowOptions): Promise<PluginWindow>;
    /**
     * Brings the app's own window to the front, also when it is minimized, and
     * goes to `path` there. Only right after a click in the floating window,
     * which stays open.
     */
    showApp(path?: string): void;
  };
  /**
   * Last.fm reads with the app's API key, which plugins never see.
   * `available` is false in a build without a key; `get` then throws.
   * Only methods that read (`*.get…` and `*.search`). An answer is kept and
   * shared until the app reloads, unless `fresh` asks for a new one. Calls
   * are spread out, a few at a time, with those of other plugins.
   */
  lastfm: {
    readonly available: boolean;
    get(
      method: string,
      params?: Record<string, string>,
      options?: { fresh?: boolean },
    ): Promise<Record<string, unknown>>;
    /**
     * Signs and sends up to 50 scrobbles to the linked Last.fm account, with
     * the app's secret and the user's session key, which plugins never see.
     * Resolves with how many Last.fm accepted and ignored; rejects when the
     * call fails or no account is linked.
     */
    scrobble(
      scrobbles: LastfmScrobble[],
    ): Promise<{ accepted: number; ignored: number }>;
    /**
     * The scrobbles the app saved under `scrobble-cache` until 4.6, newest
     * first, which are then removed. Empty when there are none.
     */
    takeLegacyScrobbles(): Promise<LastfmScrobble[]>;
  };
  /** ListenBrainz, with the user's token, which plugins never see. */
  listenbrainz: {
    /**
     * Reads public statistics, such as `/stats/user/{name}/artists`, and since
     * API 5.17 a user's listens (`/user/{name}/listens`), the playlists
     * made for them (`/user/{name}/playlists/createdfor`) and a public
     * playlist (`/playlist/{mbid}`), without the token. Undefined when
     * ListenBrainz has none for the user yet.
     * Spread out as Last.fm's calls are.
     */
    get(
      path: string,
      params?: Record<string, string>,
    ): Promise<Record<string, unknown> | undefined>;
    /**
     * Sends up to 1000 listens as an `import`, the kind for listens sent
     * later. Rejects when the call fails or no account is linked.
     */
    submit(listens: ListenBrainzListen[]): Promise<void>;
  };
  /** Which scrobbling accounts are linked, never their keys. */
  accounts: {
    readonly lastfm: boolean;
    readonly listenbrainz: boolean;
    /**
     * The user name of a linked account, or undefined when it is not linked.
     * Needs the permission `accounts:read` in plugin.json.
     */
    user(service: ScrobbleService): Promise<string | undefined>;
  };
  /** The app's own scrobbles. */
  scrobbling: {
    /**
     * Hands the app's scrobbles to `holder` before they are sent, so it can
     * keep them back from Last.fm, ListenBrainz or both. Until the plugin
     * stops. Throws when another plugin holds scrobbles back already.
     */
    holdBack(holder: ScrobbleHolder): void;
  };
  /**
   * Looks for the whole app, for each person to choose from in Preferences ›
   * Appearance. They need not be in the manifest. Since API 5.9.
   */
  skins: {
    define(id: string, skin: PluginSkin | PluginSkinReference): void;
  };
  /** The plugin's pages in Preferences › Plugins. Only ids in the manifest. */
  settingsPages: {
    define(id: string, page: PluginSettingsPage): void;
    /** The text under the page's row, such as a count. */
    setSubtitle(id: string, subtitle: string): void;
  };
  /**
   * MusicBrainz reads, such as `get('/artist/{mbid}', { inc: 'url-rels' })`,
   * through the app's queue: at most one call a second, for the app and
   * every plugin together, retried when MusicBrainz is busy.
   */
  musicbrainz: {
    get(
      path: string,
      params?: Record<string, string>,
    ): Promise<Record<string, unknown>>;
  };
  /** The app's language, such as `en`. */
  readonly language: string;
  /**
   * Keeps the paragraphs, line breaks, lists, emphasis and http(s) links of
   * outside HTML, and drops everything else. Links open in a new tab.
   */
  sanitize(html: string): string;
  /** The values of the settings in the manifest. */
  settings: PluginSettings;
  /** The parametric equalizer: needs `equalizer:read` or `equalizer:write`. */
  equalizer: PluginEqualizer;
  /** The volume where the music plays. Since API 5.9. */
  volume: PluginVolume;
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
