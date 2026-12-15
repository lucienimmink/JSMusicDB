import { LitElement } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import buttons from '../../styles/buttons';
import controls from '../../styles/controls';
import player from '../../styles/player';
import progress from '../../styles/progress-bar';
import seekbar from '../../styles/seekbar';
import responsive from '../../styles/responsive';
import smallMuted from '../../styles/small-muted';
import motion from '../../styles/motion';
import dropped from '../../styles/dropped';
import {
  navigationContext,
  playerContext,
  pluginContext,
  settingsContext,
} from '../../services/contexts';
import { toPluginTrack } from '../../plugins/convert';
import type { ScrobbleService } from '../../plugins/api.js';
import { ServiceConsumer } from '../../services/service-consumer';
import type { SettingChange } from '../../services/settings-service';
import type { SlideDirection } from '../../utils/animations';
import { clearAccentArt, playingAccentArt } from '../../utils/colour';
import {
  announceNowPlaying,
  getLastFMUserName,
  getTrackInfo,
  isLastFmLinked,
  scrobbleTrack,
  toggleLoved,
} from '../../utils/lastfm';
import {
  announceListenBrainzNowPlaying,
  scrobbleListenBrainzTrack,
  setRecordingFeedback,
} from '../../utils/listenbrainz';
import {
  createMediaResource,
  getServer,
  resolveMediaResourceUrl,
} from '../../utils/node-mp3stream';
import {
  PAUSE_PLAYER,
  PLAY_PLAYER,
  PLAY_PLAYER_START,
  getCurrentPlaylist,
  getCurrentTime,
  getIsShuffled,
  getNextPlaylist,
  setCurrentPlaylist,
  setCurrentTime,
  setIsShuffled,
  shuffle,
  type Playlist,
} from '../../utils/player';
import type { Track } from '../musicdb';
import {
  hasCollectionAlbum,
  isLocalTrack,
  type LocalTrack,
} from '../musicdb/local';
import { getSettingByName } from '../../utils/settings';
import { allowAccess, loadFile } from '../../utils/drop/access';
import { localArtUrl } from '../../utils/drop/art';
import { ToastEvent } from '../toast/toast-event';
import { renderPlayer } from './player-view';
import {
  continuesInto,
  pastEnd,
  SegmentClock,
  segmentStart,
  trackLength,
  trackTime,
} from './segment';

const ONEMINUTE = 1 * 60 * 1000;
const FOURMINUTES = 4 * ONEMINUTE;
/** Last.fm only takes tracks longer than this. */
const MIN_SCROBBLE_DURATION = 30 * 1000;
const STREAM_STALL_TIMEOUT_MS = 15000;
const MAX_STREAM_STALL_RECOVERIES = 2;

const POSITION_PERSIST_INTERVAL = 5;

const UNTAGGED_GAIN = -11;

const dbToGain = (db: number) => Math.pow(10, db / 20);

/** Playlists that another follows when they end (Preferences › Playback). */
const CONTINUES = new Set([
  'album',
  'random',
  'radio-pref',
  'radio',
  'loved',
  'top',
  'weekly-jams',
]);

/** A key for a track that stays the same once a dropped track matched. */
const keyOf = (track: Track) =>
  isLocalTrack(track) ? `local:${track.local.key}` : track.id;

export const CANT_RESUME =
  "Dropped files can't be resumed. Drop them again to play.";

/** A dropped file whose folder the user has yet to allow again. */
class AccessNeeded extends Error {}

@customElement('lit-player')
export class Album extends LitElement {
  @property()
  route = '';
  @state()
  playlist: Playlist | undefined;
  /* a state, so a resumed track shows at once, before the browser lets its
     audio start (after the first click on the page) */
  @state()
  track: Track | null = null;
  @state()
  isPlaying = false;
  hasScrobbled = false;
  @state()
  isLoved = false;
  art = '';
  @state()
  isShuffled = false;
  useDynamicAccentColor = false;
  gain = 0;
  @state()
  hasErrorWhilePlaying = false;
  doNavigateToAlbum = false;
  listenbrainzToken = '';
  @state()
  private audioGeneration = 0;
  private listeners: AbortController | undefined;

  @query('audio')
  private audioElement!: HTMLAudioElement | null;
  @state()
  private titleKey = 0;
  private titleDirection: SlideDirection = 'up';

  private audioContext?: AudioContext;
  private audioSource?: MediaElementAudioSourceNode;
  private gainNode?: GainNode;
  private streamStallTimer?: number;
  private playbackGeneration = 0;
  private streamStallRecoveries = 0;
  private isRecoveringStream = false;
  private shouldResumePlayback = false;
  private lastKnownPlaybackPosition = 0;
  /** The whole second last published: positions go out once a second, and
   *  the progress bars glide in between (CSS). */
  private publishedSecond = -1;
  private lastPersistedPosition: number | undefined;
  /** Closed with its close button: nothing stores a position any more. */
  private isClosed = false;
  /** Stopped, not paused: no track is playing or paused until it plays again. */
  private isStopped = false;
  /** The object URL of the dropped file that plays, until another plays. */
  private localUrl: { file: File; url: string } | undefined;
  /** A restored dropped file waits for the user to allow its folder. */
  private waitingForAccess: number | undefined;
  private readonly segmentClock = new SegmentClock(() => this._onSegmentEnd());
  private readonly playback = new ServiceConsumer(
    this,
    playerContext,
    (playback, signal) => {
      playback.setAudioSource(this.audioSource);
      playback.attachController(
        {
          startCurrentPlaylist: () => this._startCurrentPlaylist(),
          loadCurrentPlaylist: () => this._loadCurrentPlaylist(),
          togglePlayPause: () => this._togglePlayPause(),
          toggleLoved: () => this._toggleLoved(),
          previous: () => void this._previous(),
          next: () => void this._next(),
          setPosition: seconds => void this._play(seconds),
          toggleShuffle: () => this._toggleShuffled(),
          refreshTrack: () => this._refreshTrack(),
          replaceTrack: (track, replacement) =>
            void this._replaceTrack(track, replacement),
        },
        signal,
      );
      if (!this.restoring)
        this.restoring = this._restore(playback.takePending());
    },
  );
  /** Restoring the playlist, once, when the player starts. */
  private restoring: Promise<void> | undefined;
  private readonly navigation = new ServiceConsumer(this, navigationContext);
  private readonly plugins = new ServiceConsumer(this, pluginContext);
  protected readonly settingsService = new ServiceConsumer(
    this,
    settingsContext,
    (settings, signal) => {
      settings.on('change', change => void this._toggleSetting(change), {
        signal,
      });
    },
  );

  static styles = [
    progress,
    seekbar,
    controls,
    responsive,
    buttons,
    player,
    smallMuted,
    motion,
    dropped,
  ];
  constructor() {
    super();
    getSettingByName('dynamicTheme').then(dynamicTheme => {
      this.useDynamicAccentColor = !!dynamicTheme;
    });

    getSettingByName('followTrack').then(followTrack => {
      this.doNavigateToAlbum = !!followTrack;
    });

    getSettingByName('listenbrainzToken').then(listenbrainzToken => {
      this.listenbrainzToken = listenbrainzToken ?? '';
    });

    getIsShuffled().then(isShuffled => {
      if (isShuffled) {
        this._toggleShuffled();
      }
    });
    const { mediaSession } = navigator;
    mediaSession.setActionHandler('play', () => this._togglePlayPause());
    mediaSession.setActionHandler('pause', () => this._togglePlayPause());
    mediaSession.setActionHandler('stop', () => this._stop());
    mediaSession.setActionHandler('previoustrack', () => this._previous());
    mediaSession.setActionHandler('nexttrack', () => this._next());
  }
  _shuffleCollection() {
    const playlist = this.playlist;
    if (playlist && !playlist.shuffledIndices) {
      playlist.shuffledIndices = shuffle(
        playlist.tracks.map((_track, index) => index),
      );
    }
  }
  connectedCallback() {
    super.connectedCallback();
    this.listeners = new AbortController();
    const { signal } = this.listeners;
    window.addEventListener('pagehide', this._flushPosition, { signal });
    document.addEventListener('visibilitychange', this._flushPosition, {
      signal,
    });
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.listeners?.abort();
    this.listeners = undefined;
    this.segmentClock.clear();
    this._flushPosition();
    this.playback.value?.setAudioSource(undefined);
    playingAccentArt(null);
  }
  private _setAudioSource(source: MediaElementAudioSourceNode | undefined) {
    this.audioSource = source;
    this.playback.value?.setAudioSource(source);
  }
  private _persistPosition(position: number, force = false) {
    // closed: the stored position stays reset
    if (this.isClosed) return;
    if (
      !force &&
      this.lastPersistedPosition !== undefined &&
      Math.abs(position - this.lastPersistedPosition) <
        POSITION_PERSIST_INTERVAL
    ) {
      return;
    }
    this.lastPersistedPosition = position;
    void setCurrentTime(position);
  }
  private _flushPosition = () => {
    const player = this.audioElement;
    if (player && this.track) {
      this._persistPosition(trackTime(this.track, player.currentTime), true);
    }
  };
  /**
   * A dropped playlist after a restart: the tracks that could not be saved
   * are gone, and the user is told so (the playlists page says it too).
   */
  private _restored(playlist: Playlist | undefined) {
    if (playlist?.dropped?.unresumable) {
      this.dispatchEvent(new ToastEvent(CANT_RESUME));
    }
    return playlist;
  }
  /**
   * The player starts: it does what it was asked before it was there, or
   * readies the playlist where it was, without playing. Opening JSMusicDB
   * never starts music.
   */
  private async _restore(pending: 'start' | 'load' | undefined) {
    if (pending === 'start') return this._startCurrentPlaylist();
    if (pending === 'load') return this._loadCurrentPlaylist();
    this.playlist = await this._restored(await getCurrentPlaylist());
    if (!this.playlist?.tracks.length) return;
    const time = await getCurrentTime();
    await this._play(Number(time || 0), null, { paused: true });
  }
  _startCurrentPlaylist() {
    getCurrentPlaylist().then(playlist => {
      this.playlist = playlist;
      this._play(0);
    });
  }
  /** Stops what plays, and readies the current playlist's track without playing it. */
  _loadCurrentPlaylist() {
    this._stop();
    getCurrentPlaylist().then(playlist => {
      this.playlist = playlist;
      void this._play(0, null, { paused: true });
    });
  }
  /** Plays a track; `paused` readies it, and Play starts it. */
  async _play(
    startPosition = 0,
    track: Track | null = null,
    { paused = false } = {},
  ) {
    const generation = ++this.playbackGeneration;
    this.isClosed = false;
    this.isStopped = false;
    this._resetStreamStallRecovery();
    this.isRecoveringStream = false;
    this.track = this._selectTrack(track);
    if (!this.track) return;
    this.shouldResumePlayback = !paused;
    this.lastKnownPlaybackPosition = startPosition;

    this.waitingForAccess = undefined;
    this.segmentClock.clear();

    try {
      await this._prepareAudioContext(Number(this.track.samplerate));
    } catch (error) {
      this._handlePlaybackError(error);
      return;
    }

    // a dropped file plays without the server
    const local = isLocalTrack(this.track);
    const server = local ? '' : await getServer();
    if (!local && !server) {
      this._handlePlaybackError(
        new Error('No node-mp3stream server configured'),
      );
      return;
    }
    const player = this.audioElement;
    await this._setGain();
    if (!player || !this.track) {
      console.warn('no player found :(');
      return;
    }

    player.crossOrigin = 'anonymous';
    let url: string;
    try {
      url = isLocalTrack(this.track)
        ? await this._getLocalURL(this.track)
        : await this._getTrackURL(server ?? '');
    } catch (error) {
      if (generation !== this.playbackGeneration) return;
      if (error instanceof AccessNeeded) {
        // a click on Play asks for it
        this.waitingForAccess = startPosition;
        this.isPlaying = false;
        return;
      }
      this._handlePlaybackError(error);
      return;
    }
    if (generation !== this.playbackGeneration) return;
    if (player.src !== url) player.src = url;
    // a track of a cue sheet starts inside its file
    const start = segmentStart(this.track) + startPosition;
    if (start && Math.abs(player.currentTime - start) > 0.25) {
      player.currentTime = start;
    }
    if (paused) {
      // ready, as after a restart: Play starts it
      this.isPlaying = false;
      this._scheduleTrackUpdate();
      return;
    }
    player
      .play()
      .then(() => this._handlePlaybackStart(player, startPosition))
      .catch(error => {
        if (player.error) {
          void this._recoverStalledStream(generation, true);
          return;
        }
        this._handlePlaybackError(error);
      });

    this._navigateToCurrentAlbum();
    this._scheduleTrackUpdate();
  }
  private async _prepareAudioContext(sampleRate: number) {
    const requestedSampleRate =
      Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : undefined;
    if (
      !this.audioContext ||
      (requestedSampleRate &&
        this.audioContext.sampleRate !== requestedSampleRate)
    ) {
      const previousContext = this.audioContext;
      const audioContext = requestedSampleRate
        ? new AudioContext({ sampleRate: requestedSampleRate })
        : new AudioContext();
      this.audioContext = audioContext;
      this.gainNode = undefined;
      this._setAudioSource(undefined);

      if (previousContext) {
        this.audioGeneration++;
        await Promise.all([previousContext.close(), this.updateComplete]);
      }
    }

    const player = this.audioElement;
    if (!player || !this.audioContext) {
      throw new Error('Unable to initialize audio playback');
    }

    if (!this.audioSource) {
      const source = this.audioContext.createMediaElementSource(player);
      this.gainNode = this.audioContext.createGain();
      this.gainNode.gain.value = dbToGain(this.gain);
      source.connect(this.gainNode).connect(this.audioContext.destination);
      this._setAudioSource(source);
    }
    await this.audioContext.resume();
  }
  private _selectTrack(track: Track | null): Track | null {
    if (track) return track;
    if (!this.playlist) return null;
    return this._getTrackAtCurrentIndex() ?? null;
  }
  /**
   * A dropped file as an object URL. A file restored after a restart is
   * read from its handle once the user allows its folder: Play asks.
   */
  private async _getLocalURL(track: LocalTrack) {
    if (!track.local.file) {
      const tracks = this.playlist?.tracks ?? [track];
      if (!(await allowAccess(tracks, true))) {
        if (navigator.userActivation?.isActive) {
          // the user said no: as without handles
          await this._dropUnreadable();
          throw new Error(CANT_RESUME);
        }
        throw new AccessNeeded();
      }
      await loadFile(track);
    }
    const file = track.local.file;
    if (!file) throw new Error('The dropped file is gone');
    if (this.localUrl?.file !== file) {
      if (this.localUrl) URL.revokeObjectURL(this.localUrl.url);
      this.localUrl = { file, url: URL.createObjectURL(file) };
    }
    return this.localUrl.url;
  }
  /** Leaves out the dropped files that may not be read again. */
  private async _dropUnreadable() {
    const playlist = this.playlist;
    this.dispatchEvent(new ToastEvent(CANT_RESUME));
    if (!playlist) return;
    playlist.tracks = playlist.tracks.filter(
      track => !isLocalTrack(track) || !!track.local.file,
    );
    playlist.index = 0;
    playlist.shuffledIndices = undefined;
    await setCurrentPlaylist(playlist);
  }
  private async _getTrackURL(server: string) {
    const url = this.track?.source?.url;
    if (!url) throw new Error('The current track has no media source');
    const resource = await createMediaResource(server, url, 'browser');
    return resolveMediaResourceUrl(resource.url, server);
  }
  private async _handlePlaybackStart(
    player: HTMLAudioElement,
    startPosition: number,
  ) {
    const { track, playlist } = this;
    if (!track || !playlist) return;
    this.hasErrorWhilePlaying = false;
    this.playback.value?.setError(false);
    const start = segmentStart(track) + startPosition;
    if (Math.abs(player.currentTime - start) > 0.25) player.currentTime = start;
    this.lastKnownPlaybackPosition = startPosition;
    this.segmentClock.schedule(player, track);
    this._persistPosition(startPosition, true);
    await setCurrentPlaylist(playlist);

    const username = await getLastFMUserName();
    const trackInfo = await getTrackInfo(track, username);
    this.isLoved = trackInfo?.track?.userloved === '1';
    track.isLoved = this.isLoved;
  }
  private _handlePlaybackError(error: unknown) {
    console.error(error);
    this.shouldResumePlayback = false;
    this.hasErrorWhilePlaying = true;
    this.playback.value?.setError(true);
  }
  private _navigateToCurrentAlbum() {
    const track = this.track;
    // a dropped track that is not in the collection has no album page
    if (!track || !hasCollectionAlbum(track)) return;
    if (
      this.doNavigateToAlbum &&
      this.playlist?.type !== 'album' &&
      this.route !== '/playing'
    ) {
      this.navigation.value?.showTrackAlbum(track);
    }
  }
  private _scheduleTrackUpdate() {
    setTimeout(() => {
      if (!this.track) return;
      this.playback.value?.publishTrackChange({
        track: this.track,
        type: PLAY_PLAYER_START,
      });
    }, 100);
  }
  _onended() {
    this.hasScrobbled = false;
    this.segmentClock.clear();
    this._next();
  }
  /** The end of a cue sheet's track, inside its file. */
  private _onSegmentEnd() {
    this.segmentClock.clear();
    this.hasScrobbled = false;
    void this._next(true);
  }
  _ontimeupdate() {
    const track = this.track;
    if (!track) return;
    const player = this.audioElement;
    if (player) {
      this._resetStreamStallRecovery();
      const time = trackTime(track, player.currentTime);
      // a dropped file without a length in its tags: the audio knows it
      if (!track.duration && player.duration) {
        track.duration = Math.round(trackLength(track, player.duration) * 1000);
      }
      track.position = time * 1000;
      this.lastKnownPlaybackPosition = time;
      this._persistPosition(time);
      if (pastEnd(track, player.currentTime)) {
        this._onSegmentEnd();
        return;
      }
      const second = Math.floor(time);
      if (second !== this.publishedSecond) {
        this.publishedSecond = second;
        this.playback.value?.publishTrackUpdate({
          track: track,
          type: PLAY_PLAYER,
        });
        // the position is on the track object, which changing does not
        // redraw this player's own bar and time: ask for it
        this.requestUpdate();
      }
      if (!this.hasScrobbled) this._scrobble();
      if (player.duration) {
        const duration = trackLength(track, player.duration);
        navigator.mediaSession.setPositionState({
          duration,
          position: Math.min(time, duration),
        });
      }
    }
  }
  _scrobble() {
    const track = this.track;
    if (!track) return;
    if (track.duration <= MIN_SCROBBLE_DURATION) return;
    if (track.position > FOURMINUTES || track.position > track.duration / 2) {
      this.hasScrobbled = true;
      void this._sendScrobble(track, this.listenbrainzToken, this.isLoved);
    }
  }
  /**
   * Sends a play to Last.fm and ListenBrainz, except to the services a plugin
   * holds it back from (manual scrobbling). When the plugin cannot keep it,
   * it is sent after all, so a play is never lost.
   */
  private async _sendScrobble(
    track: Track,
    listenbrainzToken: string,
    loved: boolean,
  ) {
    const send = (services: ScrobbleService[]) => {
      if (services.includes('lastfm')) scrobbleTrack(track);
      if (services.includes('listenbrainz') && listenbrainzToken) {
        scrobbleListenBrainzTrack(
          listenbrainzToken,
          {
            artist: track.trackArtist,
            title: track.title,
            album: track.album?.name ?? '',
            durationMs: track.duration,
          },
          Math.floor(Date.now()),
        );
      }
    };
    const plugins = this.plugins.value;
    let held: ScrobbleService[] = [];
    const scrobble = {
      track: toPluginTrack(track),
      scrobbledAt: Math.floor(Date.now() / 1000),
    };
    if (plugins) {
      const linked: ScrobbleService[] = [];
      if (await isLastFmLinked()) linked.push('lastfm');
      if (listenbrainzToken) linked.push('listenbrainz');
      held = plugins.heldServices(scrobble, linked);
    }
    send(
      (['lastfm', 'listenbrainz'] as ScrobbleService[]).filter(
        service => !held.includes(service),
      ),
    );
    if (held.length) {
      plugins!.hold(scrobble, held).catch(error => {
        console.error('A held-back scrobble was not kept; sending it:', error);
        send(held);
      });
    }
    this.playback.value?.publishScrobble(track, loved);
  }
  /**
   * Tells the system what plays, art or not. The art is the image the
   * Cloudinary URL fetches: full size, not the player's thumbnail.
   */
  _onloadstart() {
    const track = this.track;
    if (!track) return;
    this.publishedSecond = -1;
    const original = this.art.lastIndexOf('https://');
    // art that came with a dropped file is its own object URL
    const local = localArtUrl(track);
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.trackArtist,
      album: track.album?.name ?? '',
      artwork: local
        ? [{ src: local }]
        : original === -1
          ? []
          : [{ src: this.art.slice(original) }],
    });
  }
  _onplay() {
    const track = this.track;
    if (!track) return;
    this.isStopped = false;
    this.isPlaying = true;
    track.isPlaying = true;
    track.isPaused = false;
    announceNowPlaying(track);
    if (this.listenbrainzToken) {
      announceListenBrainzNowPlaying(this.listenbrainzToken, {
        artist: track.trackArtist,
        title: track.title,
        album: track.album?.name ?? '',
        durationMs: track.duration,
      });
    }

    this.playback.value?.publishTrackUpdate({
      track: track,
      type: PLAY_PLAYER_START,
      direction: this.titleDirection,
    });
    this.playback.value?.publishTrackChange({
      track: track,
      type: PLAY_PLAYER_START,
    });
    navigator.mediaSession.playbackState = 'playing';
    this.navigation.value?.setNowPlayingTitle({
      title: track.title,
      artist: track.trackArtist,
    });
    this._animateTitles('up');
  }
  _onpause() {
    const track = this.track;
    if (!track) return;
    this.segmentClock.clear();
    this._clearStreamStallTimer();
    this._flushPosition();
    this.isPlaying = false;
    // the pause that stopping causes: _stop already cleared the tracks
    if (this.isStopped) return;
    track.isPlaying = false;
    track.isPaused = true;
    this.playback.value?.publishTrackUpdate({
      track: track,
      type: PAUSE_PLAYER,
    });
    this.playback.value?.publishTrackChange({
      track: track,
      type: PAUSE_PLAYER,
    });
    navigator.mediaSession.playbackState = 'paused';
    this.navigation.value?.setNowPlayingTitle({ title: null, artist: null });
  }
  _onprogress() {
    const track = this.track;
    if (!track) return;
    const player = this.audioElement;
    if (player) {
      const buffered = player.buffered;
      if (buffered.length !== 0) {
        track.buffered.start =
          buffered.start(buffered.length !== 0 ? buffered.length - 1 : 0) *
          1000;
        track.buffered.end =
          buffered.end(buffered.length !== 0 ? buffered.length - 1 : 0) * 1000;
        this.playback.value?.publishTrackUpdate({ track: track });
        this.requestUpdate();
      }
      if (player.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
        this._resetStreamStallRecovery();
      }
    }
  }
  private _scheduleStreamStallRecovery() {
    const player = this.audioElement;
    // a file on this computer cannot stall
    if (isLocalTrack(this.track)) return;
    if (
      !player ||
      player.paused ||
      this.isRecoveringStream ||
      this.streamStallTimer !== undefined ||
      this.hasErrorWhilePlaying
    ) {
      return;
    }

    const generation = this.playbackGeneration;
    this.streamStallTimer = window.setTimeout(() => {
      this.streamStallTimer = undefined;
      void this._recoverStalledStream(generation);
    }, STREAM_STALL_TIMEOUT_MS);
  }
  private _clearStreamStallTimer() {
    if (this.streamStallTimer !== undefined) {
      window.clearTimeout(this.streamStallTimer);
      this.streamStallTimer = undefined;
    }
  }
  private _resetStreamStallRecovery() {
    this._clearStreamStallTimer();
    this.streamStallRecoveries = 0;
  }
  private async _recoverStalledStream(generation: number, force = false) {
    const player = this.audioElement;
    if (isLocalTrack(this.track)) {
      if (force && player?.error) {
        this._handlePlaybackError(player.error);
      }
      return;
    }
    if (
      !player ||
      (!force && player.paused) ||
      !this.shouldResumePlayback ||
      generation !== this.playbackGeneration ||
      !this.track
    ) {
      return;
    }

    if (this.streamStallRecoveries >= MAX_STREAM_STALL_RECOVERIES) {
      this._handlePlaybackError(
        new Error('Audio stream remained stalled after recovery attempts'),
      );
      return;
    }

    this.streamStallRecoveries++;
    this.isRecoveringStream = true;
    const position = Math.max(
      player.currentTime,
      this.lastKnownPlaybackPosition,
    );

    try {
      const server = await getServer();
      if (!server) throw new Error('No node-mp3stream server configured');
      const url = await this._getTrackURL(server);
      if (
        generation !== this.playbackGeneration ||
        !this.shouldResumePlayback ||
        player !== this.audioElement
      ) {
        return;
      }

      const loaded = new Promise<void>((resolve, reject) => {
        const loadTimeout = window.setTimeout(() => {
          cleanup();
          reject(new Error('Timed out reloading stalled audio stream'));
        }, STREAM_STALL_TIMEOUT_MS);
        const cleanup = () => {
          window.clearTimeout(loadTimeout);
          player.removeEventListener('loadedmetadata', onLoaded);
          player.removeEventListener('error', onError);
        };
        const onLoaded = () => {
          cleanup();
          resolve();
        };
        const onError = () => {
          cleanup();
          reject(new Error('Unable to reload stalled audio stream'));
        };

        player.addEventListener('loadedmetadata', onLoaded, { once: true });
        player.addEventListener('error', onError, { once: true });
      });

      player.src = url;
      player.load();
      await loaded;

      if (generation !== this.playbackGeneration) return;
      player.currentTime = position;
      if (this.shouldResumePlayback) {
        await player.play();
      }
    } catch (error) {
      if (generation === this.playbackGeneration) {
        this._handlePlaybackError(error);
      }
    } finally {
      if (generation === this.playbackGeneration) {
        this.isRecoveringStream = false;
      }
    }
  }
  _togglePlayPause() {
    // a restored dropped file: this click lets the browser ask for access
    if (this.waitingForAccess !== undefined) {
      void this._play(this.waitingForAccess);
      return;
    }
    const player = this.audioElement;
    if (player) {
      if (this.isPlaying) {
        this.shouldResumePlayback = false;
        player.pause();
        return;
      }
      this.shouldResumePlayback = true;
      if (player.error) {
        void this._recoverStalledStream(this.playbackGeneration, true);
        return;
      }
      player.play().catch(error => {
        if (player.error) {
          void this._recoverStalledStream(this.playbackGeneration, true);
          return;
        }
        this._handlePlaybackError(error);
      });
    }
  }
  async _previous() {
    const playlist = await getCurrentPlaylist();
    this.playlist = playlist;
    if (!playlist) return;
    const index = playlist.index ?? 0;
    const current = playlist.tracks[index];
    if (current) {
      current.isPlaying = false;
      current.isPaused = false;
    }
    playlist.index = Math.max(index - 1, 0);
    const track = this._getTrackAtCurrentIndex();
    if (!track) return;
    this._animateTitles('down');
    track.isPlaying = false;
    this._play(0, track);
  }
  async _next(atSegmentEnd = false) {
    const playlist = await getCurrentPlaylist();
    this.playlist = playlist;
    if (!playlist) return;
    const index = playlist.index ?? 0;
    const current = playlist.tracks[index];
    if (current) {
      current.isPlaying = false;
      current.isPaused = false;
    }
    if (index >= playlist.tracks.length - 1) {
      const continuesPlay =
        CONTINUES.has(playlist.type) && (await getSettingByName('continues'));
      if (continuesPlay) {
        this.playback.value?.playlistLoading();
        const nextPlaylist = await getNextPlaylist(playlist);
        if (!nextPlaylist.index) nextPlaylist.index = 0;
        this.playlist = nextPlaylist;
        await setCurrentPlaylist(nextPlaylist);
        this.playback.value?.playlistLoaded();
        this._play();
        return;
      }
      this.navigation.value?.setNowPlayingTitle({ title: null, artist: null });
      this._stop();
      return;
    }
    playlist.index = index + 1;
    const track = this._getTrackAtCurrentIndex();
    if (track) {
      track.isPlaying = false;
    }
    this._animateTitles('up');
    const player = this.audioElement;
    if (
      atSegmentEnd &&
      player &&
      !player.paused &&
      continuesInto(this.track, track)
    ) {
      this._continueInFile(player, track!);
      return;
    }
    this._play(0, track ?? null);
  }
  /**
   * The next track of a cue sheet goes on where this one ends, in the same
   * file: the audio plays on, and only the track changes.
   */
  private _continueInFile(player: HTMLAudioElement, track: Track) {
    ++this.playbackGeneration;
    this.track = track;
    this.hasScrobbled = false;
    this.publishedSecond = -1;
    this.segmentClock.schedule(player, track);
    void setCurrentPlaylist(this.playlist!);
    this._persistPosition(0, true);
    this._onloadstart();
    this._onplay();
    this._scheduleTrackUpdate();
  }
  /** Shows the current track's details again, once they changed. */
  private _refreshTrack() {
    const track = this.track;
    const fresh = track
      ? this.playlist?.tracks.find(other => keyOf(other) === keyOf(track))
      : undefined;
    if (track && fresh && fresh !== track) {
      fresh.isPlaying = track.isPlaying;
      fresh.isPaused = track.isPaused;
      fresh.position = track.position;
      fresh.buffered = track.buffered;
      this.track = fresh;
    } else {
      this.requestUpdate();
    }
    void this._setGain();
    this._onloadstart();
  }
  /**
   * Plays `replacement` in place of the track that plays, from where it
   * is: a dropped file that gives way to the collection's copy.
   */
  private async _replaceTrack(track: Track, replacement: Track) {
    const current = this.track;
    if (!current || keyOf(current) !== keyOf(track)) return;
    const player = this.audioElement;
    const position = player ? trackTime(current, player.currentTime) : 0;
    const wasPlaying = this.isPlaying;
    if (this.localUrl) {
      URL.revokeObjectURL(this.localUrl.url);
      this.localUrl = undefined;
    }
    await this._play(position, replacement);
    if (!wasPlaying) this.audioElement?.pause();
  }
  private _animateTitles(direction: SlideDirection) {
    this.titleDirection = direction;
    this.titleKey++;
  }
  private _getTrackAtCurrentIndex(): Track | undefined {
    const playlist = this.playlist;
    if (!playlist) return undefined;
    const index = playlist.index ?? 0;
    if (!this.isShuffled) return playlist.tracks[index];
    this._shuffleCollection();
    return playlist.tracks[playlist.shuffledIndices?.[index] ?? 0];
  }
  /**
   * Stops playing: no track of the playlist is playing or paused any more,
   * and the lists that show one are told so. The pause it causes leaves
   * that as it is (see _onpause).
   */
  _stop() {
    const player = this.audioElement;
    this.isStopped = true;
    this.isPlaying = false;
    for (const track of this.playlist?.tracks ?? []) {
      track.isPlaying = false;
      track.isPaused = false;
    }
    const track = this.track;
    if (track) {
      track.isPlaying = false;
      track.isPaused = false;
      this.playback.value?.publishTrackUpdate({ track, type: PAUSE_PLAYER });
      this.playback.value?.publishTrackChange({ track, type: PAUSE_PLAYER });
    }
    this.shouldResumePlayback = false;
    if (player) {
      player.pause();
    }
    navigator.mediaSession.playbackState = 'none';
    playingAccentArt(null);
    this.playback.value?.stopped();
  }
  /**
   * Closes the player: stops playing, and resets the stored position, so the
   * playlist starts from the beginning of its track next time.
   */
  async _close() {
    this.isClosed = true;
    this.navigation.value?.setNowPlayingTitle({ title: null, artist: null });
    this._stop();
    await setCurrentTime(0);
  }
  /** The end of a segment, timed again whenever the audio's clock moves. */
  private _rescheduleSegment() {
    const player = this.audioElement;
    if (player) this.segmentClock.schedule(player, this.track);
  }
  _toggleLoved() {
    const track = this.track;
    if (!track) return;
    this.isLoved = !this.isLoved;
    toggleLoved(track, this.isLoved).then(() => {
      track.isLoved = this.isLoved;
    });
    if (this.listenbrainzToken) {
      setRecordingFeedback(this.listenbrainzToken, track, this.isLoved ? 1 : 0);
    }
  }
  _toggleShuffled() {
    this.isShuffled = !this.isShuffled;
    this.playback.value?.setShuffled(this.isShuffled);
    setIsShuffled(this.isShuffled);
  }
  _setArt(e: CustomEvent<{ art: string }>) {
    this.art = e.detail.art;
    if (this.useDynamicAccentColor) {
      this._setDynamicAccentColor();
    }
    this._onloadstart();
  }
  _setDynamicAccentColor() {
    playingAccentArt(this.art || null);
  }
  async _toggleSetting({ setting, value }: SettingChange) {
    switch (setting) {
      case 'dynamicTheme':
        this.useDynamicAccentColor = value;
        if (this.useDynamicAccentColor) {
          this._setDynamicAccentColor();
        } else {
          clearAccentArt();
        }
        break;
      case 'replaygain':
        this._setGain();
        break;
      case 'followTrack':
        this.doNavigateToAlbum = value;
        break;
      case 'listenbrainzToken':
        this.listenbrainzToken = value;
        break;
    }
  }
  async _setGain() {
    if (!(await getSettingByName('replaygain'))) {
      this.gain = 0;
    } else {
      // an album, or a dropped playlist of one album: the album gain
      const albumGain =
        this.playlist?.type === 'album' ||
        (this.playlist?.type === 'dropped' && !!this.playlist.album);
      const tagged = Number(
        albumGain ? this.track?.album?.albumGain : this.track?.trackGain,
      );
      this.gain = Math.min(
        Number.isFinite(tagged) && tagged !== 0 ? tagged : UNTAGGED_GAIN,
        0,
      );
    }
    if (this.gainNode) this.gainNode.gain.value = dbToGain(this.gain);
  }
  render() {
    return renderPlayer({
      titleKey: this.titleKey,
      titleDirection: this.titleDirection,
      audioGeneration: this.audioGeneration,
      track: this.track,
      isPlaying: this.isPlaying,
      isLoved: this.isLoved,
      isShuffled: this.isShuffled,
      hasErrorWhilePlaying: this.hasErrorWhilePlaying,
      onEnded: () => this._onended(),
      onTimeUpdate: () => this._ontimeupdate(),
      onPlay: () => this._onplay(),
      onPause: () => this._onpause(),
      onProgress: () => this._onprogress(),
      onWaiting: () => this._scheduleStreamStallRecovery(),
      onError: () => {
        if (this.shouldResumePlayback) {
          void this._recoverStalledStream(this.playbackGeneration, true);
        }
      },
      onCanPlay: () => {
        this._resetStreamStallRecovery();
      },
      onPlaying: () => {
        this._resetStreamStallRecovery();
        this._rescheduleSegment();
      },
      onClockChange: () => this._rescheduleSegment(),
      onLoadStart: () => this._onloadstart(),
      onSeek: seconds => void this._play(seconds),
      onPrevious: () => this._previous(),
      onTogglePlayPause: () => this._togglePlayPause(),
      onNext: () => this._next(),
      onToggleLoved: () => this._toggleLoved(),
      onToggleShuffled: () => this._toggleShuffled(),
      onClose: () => void this._close(),
      onArt: event => this._setArt(event),
    });
  }
}
