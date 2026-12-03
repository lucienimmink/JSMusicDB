import type { Track } from '../components/musicdb';
import { TypedEventTarget } from './typed-event-target';

export const PLAY_PLAYER = 'play-player';
export const PLAY_PLAYER_START = 'play-player-start';
export const PAUSE_PLAYER = 'pause-player';

/** Why a track update was published. */
export type PlayerUpdateType =
  typeof PLAY_PLAYER | typeof PLAY_PLAYER_START | typeof PAUSE_PLAYER;

/**
 * A musicdbcore track. The player keeps its runtime state (`isPlaying`,
 * `position`, `buffered`, …) on the track itself.
 */
export type PlayerTrack = Track;

export interface PlayerTrackUpdate {
  track: PlayerTrack;
  type?: PlayerUpdateType;
}

export interface AccentColor {
  r: number;
  g: number;
  b: number;
}

export interface PlayerEvents {
  /**
   * Playback state of the current track changed. Published on every audio
   * `timeupdate` and `progress`, so listeners must stay cheap.
   */
  'track-update': PlayerTrackUpdate;
  /** The current track started, paused or was (re)announced. */
  'track-change': PlayerTrackUpdate;
  'shuffle-change': { isShuffled: boolean };
  'accent-color-change': { color: AccentColor };
  'error-change': { hasError: boolean };
  /** The player is visible (a playlist was started) or stopped. */
  'active-change': { active: boolean };
  'playlist-loading': Record<string, never>;
  'playlist-loaded': Record<string, never>;
  /** Number of tracks collected so far while generating a playlist. */
  'playlist-length-change': { length: number };
}

/** Implemented by the element that owns the `<audio>` element. */
export interface PlayerController {
  startCurrentPlaylist(): void;
  togglePlayPause(): void;
  toggleLoved(): void;
  previous(): void;
  next(): void;
  setPosition(seconds: number): void;
  toggleShuffle(): void;
}

export class PlayerService extends TypedEventTarget<PlayerEvents> {
  private controller: PlayerController | undefined;
  private _active = false;
  private _isShuffled = false;
  private _hasError = false;
  private _accentColor: AccentColor | undefined;
  private _currentTrack: PlayerTrack | undefined;
  private _audioSource: MediaElementAudioSourceNode | undefined;

  get active() {
    return this._active;
  }
  get isShuffled() {
    return this._isShuffled;
  }
  get hasError() {
    return this._hasError;
  }
  get accentColor() {
    return this._accentColor;
  }
  /** The track that was last published by the player. */
  get currentTrack() {
    return this._currentTrack;
  }
  /** Web Audio source of the playing `<audio>` element, for visualizers. */
  get audioSource() {
    return this._audioSource;
  }

  /**
   * Routes player commands to `controller` until `signal` aborts.
   */
  attachController(controller: PlayerController, signal: AbortSignal) {
    if (signal.aborted) return;
    this.controller = controller;
    signal.addEventListener(
      'abort',
      () => {
        if (this.controller === controller) this.controller = undefined;
      },
      { once: true },
    );
  }

  // Commands -----------------------------------------------------------------

  /**
   * Shows the player and starts the stored current playlist. A player that is
   * not mounted yet starts the stored playlist itself once it is created.
   */
  startCurrentPlaylist() {
    this._setActive(true);
    this.controller?.startCurrentPlaylist();
  }
  togglePlayPause() {
    this.controller?.togglePlayPause();
  }
  toggleLoved() {
    this.controller?.toggleLoved();
  }
  previous() {
    this.controller?.previous();
  }
  next() {
    this.controller?.next();
  }
  setPosition(seconds: number) {
    this.controller?.setPosition(seconds);
  }
  toggleShuffle() {
    this.controller?.toggleShuffle();
  }

  // State published by the player ----------------------------------------------

  publishTrackUpdate(update: PlayerTrackUpdate) {
    this._currentTrack = update.track;
    this.emit('track-update', update);
  }
  publishTrackChange(update: PlayerTrackUpdate) {
    this._currentTrack = update.track;
    this.emit('track-change', update);
  }
  setAudioSource(source: MediaElementAudioSourceNode | undefined) {
    this._audioSource = source;
  }
  setShuffled(isShuffled: boolean) {
    this._isShuffled = isShuffled;
    this.emit('shuffle-change', { isShuffled });
  }
  setAccentColor(color: AccentColor) {
    this._accentColor = color;
    this.emit('accent-color-change', { color });
  }
  setError(hasError: boolean) {
    this._hasError = hasError;
    this.emit('error-change', { hasError });
  }
  stopped() {
    this._setActive(false);
  }
  playlistLoading() {
    this.emit('playlist-loading', {});
  }
  playlistLoaded() {
    this.emit('playlist-loaded', {});
  }
  setPlaylistLength(length: number) {
    this.emit('playlist-length-change', { length });
  }

  private _setActive(active: boolean) {
    this._active = active;
    this.emit('active-change', { active });
  }
}

export const playerService = new PlayerService();
