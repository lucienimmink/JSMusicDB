import type { Track } from '../components/musicdb';
import type { SlideDirection } from '../utils/animations';
import { TypedEventTarget } from './typed-event-target';
import type { AudioTap } from '../utils/audio-tap';

export const PLAY_PLAYER = 'play-player';
export const PLAY_PLAYER_START = 'play-player-start';
export const PAUSE_PLAYER = 'pause-player';

export type PlayerUpdateType =
  typeof PLAY_PLAYER | typeof PLAY_PLAYER_START | typeof PAUSE_PLAYER;

export type PlayerTrack = Track;

export interface PlayerTrackUpdate {
  track: PlayerTrack;
  type?: PlayerUpdateType;
  /** Which way the titles slide when a track starts playing. */
  direction?: SlideDirection;
}

export interface PlayerEvents {
  'track-update': PlayerTrackUpdate;
  'track-change': PlayerTrackUpdate;
  /** Details of tracks changed in place: rows that show one draw it again. */
  'details-change': Record<string, never>;
  /** The player scrobbled the track to Last.fm and/or ListenBrainz. */
  scrobble: { track: PlayerTrack; loved: boolean; listenedAt: number };
  /** The audio went to another position in the track, in seconds. */
  seek: { position: number };
  'shuffle-change': { isShuffled: boolean };
  'error-change': { hasError: boolean };
  'active-change': { active: boolean };
  /** The audio plays from another source, for the visualisations. */
  'audio-source-change': {
    source: AudioTap | undefined;
  };
  /** A visualizer shows, or none does any more. */
  'visualizing-change': { visualizing: boolean };
  /** The player has other art for the current track, or none. */
  'art-change': { art: string | undefined };
  'playlist-loading': Record<string, never>;
  'playlist-loaded': Record<string, never>;
  /** Tracks were added to the current playlist, which plays on. */
  'playlist-extended': Record<string, never>;
}

export interface PlayerController {
  startCurrentPlaylist(): void;
  /** Stops what plays, and has the current playlist's first track ready, paused. */
  loadCurrentPlaylist?(): void;
  togglePlayPause(): void;
  toggleLoved(): void;
  previous(): void;
  next(): void;
  setPosition(seconds: number): void;
  toggleShuffle(): void;
  /** Where the audio is in the track, in seconds, when it has any. */
  currentTime?(): number | undefined;
  /** The current track's details changed: show them, and its art. */
  /** Shows the current track's details again, and says which one that is. */
  refreshTrack?(): Track | undefined;
  /** Plays `replacement` in place of `track`, from the same position. */
  replaceTrack?(track: Track, replacement: Track): void;
  /** The current playlist has more tracks: they play after the ones it had. */
  playlistExtended?(): Promise<void>;
}

/** The visualizer of Now playing. */
const ON_PAGE = Symbol('now-playing');

export class PlayerService extends TypedEventTarget<PlayerEvents> {
  private controller: PlayerController | undefined;
  /** A start or load asked for before the player was there, for it to do then. */
  private pending: 'start' | 'load' | 'remote' | 'paused' | undefined;
  private _active = false;
  private _isShuffled = false;
  private _hasError = false;
  private _currentTrack: PlayerTrack | undefined;
  private _audioSource: AudioTap | undefined;
  /** Where visualizers show: on Now playing, or places of their own. */
  private readonly visualizers = new Set<symbol>();
  private _art: string | undefined;

  get active() {
    return this._active;
  }
  get isShuffled() {
    return this._isShuffled;
  }
  get hasError() {
    return this._hasError;
  }
  get currentTrack() {
    return this._currentTrack;
  }
  /**
   * Where the audio is in the track at this moment, in seconds. The track's
   * own `position` is updated with the audio's events, a few times a second,
   * and published once a second.
   */
  get currentTime() {
    return this.controller?.currentTime?.();
  }
  get audioSource() {
    return this._audioSource;
  }

  /** The player is there: it takes what waits for it with takePending(). */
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

  /**
   * Plays the current playlist. The player is only there once something
   * plays: until it is, it waits as `pending`, which it takes when it starts.
   */
  startCurrentPlaylist() {
    if (this.controller) this.controller.startCurrentPlaylist();
    else this.pending = 'start';
    this._setActive(true);
  }
  /**
   * Shows the player, which resumes the current playlist where it was, at
   * the stored position: as the app starts. A start or load asked for
   * already goes first.
   */
  resumeCurrentPlaylist() {
    this._setActive(true);
  }
  /** As resumeCurrentPlaylist, but it waits for Play: after following another device. */
  resumePaused() {
    this.pending = 'paused';
    this._setActive(true);
  }
  /** As startCurrentPlaylist, but it waits for Play. */
  loadCurrentPlaylist() {
    if (this.controller) this.controller.loadCurrentPlaylist?.();
    else this.pending = 'load';
    this._setActive(true);
  }
  /**
   * Shows the player for a track another device sends: it doesn't restore
   * this device's own playlist, the track takes its place.
   */
  showForRemote() {
    if (!this.controller) this.pending = 'remote';
    this._setActive(true);
  }
  /** What the player was asked to do before it was there; once. */
  takePending() {
    const pending = this.pending;
    this.pending = undefined;
    return pending;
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
  /**
   * The details of tracks in the current playlist changed, as a dropped
   * playlist's do once they are matched or looked up: the player and the
   * lists show them again.
   */
  trackDetailsChanged() {
    // the player may be on another track already, not announced yet: with the
    // one before it, the lists would take the new one for not active
    const track = this.controller?.refreshTrack?.();
    if (track) this._currentTrack = track;
    this.emit('details-change', {});
    if (this._currentTrack) {
      this.emit('track-update', { track: this._currentTrack });
    }
  }
  replaceTrack(track: Track, replacement: Track) {
    this.controller?.replaceTrack?.(track, replacement);
  }

  publishTrackUpdate(update: PlayerTrackUpdate) {
    this._currentTrack = update.track;
    this.emit('track-update', update);
  }
  publishTrackChange(update: PlayerTrackUpdate) {
    this._currentTrack = update.track;
    this.emit('track-change', update);
  }
  publishScrobble(
    track: PlayerTrack,
    loved = false,
    listenedAt = Math.floor(Date.now() / 1000),
  ) {
    this.emit('scrobble', { track, loved, listenedAt });
  }
  publishSeek(position: number) {
    this.emit('seek', { position });
  }
  setAudioSource(source: AudioTap | undefined) {
    this._audioSource = source;
    this.emit('audio-source-change', { source });
  }
  /** Whether a visualizer shows, which wants audio to listen to. */
  get visualizing() {
    return this.visualizers.size > 0;
  }
  /** Whether one shows apart from the page, also while that is hidden. */
  get visualizingApart() {
    return this.visualizers.size > (this.visualizers.has(ON_PAGE) ? 1 : 0);
  }
  setVisualizing(visualizing: boolean, place = ON_PAGE) {
    if (visualizing === this.visualizers.has(place)) return;
    if (visualizing) this.visualizers.add(place);
    else this.visualizers.delete(place);
    this.emit('visualizing-change', { visualizing: this.visualizing });
  }
  /** The address of the art the player shows, at its size there. */
  get art() {
    return this._art;
  }
  setArt(art: string | undefined) {
    if (art === this._art) return;
    this._art = art;
    this.emit('art-change', { art });
  }
  setShuffled(isShuffled: boolean) {
    this._isShuffled = isShuffled;
    this.emit('shuffle-change', { isShuffled });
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
  async playlistExtended() {
    await this.controller?.playlistExtended?.();
    this.emit('playlist-extended', {});
  }

  private _setActive(active: boolean) {
    this._active = active;
    this.emit('active-change', { active });
  }
}

export const playerService = new PlayerService();
