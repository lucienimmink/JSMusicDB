import { LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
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
import { ServiceConsumer } from '../../services/service-consumer';
import type { SettingChange } from '../../services/settings-service';
import type { SlideDirection } from '../../utils/animations';
import { clearAccentArt, playingAccentArt } from '../../utils/colour';
import {
  announceNowPlaying,
  getLastFMUserName,
  getTrackInfo,
  toggleLoved,
} from '../../utils/lastfm';
import {
  announceListenBrainzNowPlaying,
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
  currentDroppedPlaylist,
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
import { hasCollectionAlbum, isLocalTrack } from '../musicdb/local';
import { getSettingByName } from '../../utils/settings';
import {
  activePreset,
  sanitizeBalance,
  sanitizeEqSettings,
} from '../../utils/eq/model';
import { ToastEvent } from '../toast/toast-event';
import { AudioGraph, replayGain } from './audio-graph';
import { AccessNeeded, CANT_RESUME, LocalFileUrls } from './local-files';
import {
  handleMediaSession,
  mediaMetadata,
  showPosition,
  type MediaSessionActions,
} from './media-session';
import { handlePlaybackKeys } from './playback-keys';
import { renderPlayer } from './player-view';
import { NextTrack, PRELOAD_SECONDS, release } from './next-track';
import { PositionStore } from './position-store';
import { sendScrobble, shouldScrobble } from './scrobbling';
import { StreamRecovery } from './stream-recovery';
import { telemetry } from '../../services/telemetry';
import {
  continuesInto,
  pastEnd,
  sameFile,
  SegmentClock,
  segmentStart,
  trackLength,
  trackTime,
} from './segment';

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

export { CANT_RESUME } from './local-files';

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
  @state()
  hasErrorWhilePlaying = false;
  doNavigateToAlbum = false;
  listenbrainzToken = '';
  @state()
  private audioGeneration = 0;
  private listeners: AbortController | undefined;

  /** Which of the two audio elements plays: the other loads the next track. */
  private deck = 0;
  private get audioElement() {
    return this._deckElement(this.deck);
  }
  private get spareElement() {
    return this._deckElement(1 - this.deck);
  }
  private _deckElement(deck: number) {
    return (
      this.renderRoot?.querySelector<HTMLAudioElement>(
        `audio[data-deck="${deck}"]`,
      ) ?? null
    );
  }
  @state()
  private titleKey = 0;
  private titleDirection: SlideDirection = 'up';

  private readonly audio = new AudioGraph({
    audio: () => this.audioElement,
    sourceChanged: source => this.playback.value?.setAudioSource(source),
    renewAudio: () => {
      this.audioGeneration++;
      return this.updateComplete;
    },
  });
  /** Counts up with each track played: work for an older one stops. */
  private playbackGeneration = 0;
  private shouldResumePlayback = false;
  private lastKnownPlaybackPosition = 0;
  /** The whole second last published: positions go out once a second, and
   *  the progress bars glide in between (CSS). */
  private publishedSecond = -1;
  private readonly position = new PositionStore();
  /** Stopped, not paused: no track is playing or paused until it plays again. */
  private isStopped = false;
  private readonly localFiles = new LocalFileUrls();
  /** A restored dropped file waits for the user to allow its folder. */
  private waitingForAccess: number | undefined;
  private readonly segmentClock = new SegmentClock(() => this._onSegmentEnd());
  private readonly stream = new StreamRecovery({
    audio: () => this.audioElement,
    track: () => this.track,
    generation: () => this.playbackGeneration,
    shouldResume: () => this.shouldResumePlayback,
    hasError: () => this.hasErrorWhilePlaying,
    lastPosition: () => this.lastKnownPlaybackPosition,
    trackUrl: server => this._getTrackURL(server),
    fail: error => this._handlePlaybackError(error),
  });
  private readonly nextTrack = new NextTrack(
    {
      spare: () => this.spareElement,
      connect: audio => this.audio.connect(audio),
      url: async track => this._getTrackURL((await getServer()) ?? '', track),
      start: segmentStart,
    },
    keyOf,
  );
  /** Whether ReplayGain is on, as last read: a track that follows needs it at once. */
  private replayGainOn = false;
  private readonly playback = new ServiceConsumer(
    this,
    playerContext,
    (playback, signal) => {
      playback.setAudioSource(this.audio.audioSource);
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
          currentTime: () => this._currentTime(),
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

    void getSettingByName('eq').then(eq => this._setEq(eq));
    void getSettingByName('balance').then(balance =>
      this.audio.setBalance(sanitizeBalance(balance)),
    );

    getIsShuffled().then(isShuffled => {
      if (isShuffled) {
        this._toggleShuffled();
      }
    });
    handleMediaSession(this.keyActions);
  }
  /** What the media keys do, and the shortcuts for keyboards without them. */
  private readonly keyActions: MediaSessionActions = {
    togglePlayPause: () => this._togglePlayPause(),
    stop: () => this._stop(),
    previous: () => void this._previous(),
    next: () => void this._next(),
  };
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
    handlePlaybackKeys(this.keyActions, signal);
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
    this.nextTrack.discard();
    this.playback.value?.setAudioSource(undefined);
    playingAccentArt(null);
  }
  private _flushPosition = () => {
    const player = this.audioElement;
    if (player && this.track) {
      this.position.save(trackTime(this.track, player.currentTime), true);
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
   * resumes the playlist where it was. A drop asks it to load, and waits.
   */
  private async _restore(pending: 'start' | 'load' | undefined) {
    if (pending === 'start') return this._startCurrentPlaylist();
    if (pending === 'load') return this._readyCurrentPlaylist();
    this.playlist = await this._restored(await getCurrentPlaylist());
    if (!this.playlist?.tracks.length) return;
    const time = await getCurrentTime();
    await this._play(Number(time || 0));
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
    void this._readyCurrentPlaylist();
  }
  /** Without stopping first: that closes a player that just opened. */
  private async _readyCurrentPlaylist() {
    this.playlist = await getCurrentPlaylist();
    await this._play(0, null, { paused: true });
  }
  /** Plays a track; `paused` readies it, and Play starts it. */
  async _play(
    startPosition = 0,
    track: Track | null = null,
    { paused = false } = {},
  ) {
    const generation = ++this.playbackGeneration;
    this.position.closed = false;
    this.isStopped = false;
    this.stream.restart();
    const previous = this.track;
    this.track = this._selectTrack(track);
    // a seek keeps the next track loading
    if (!previous || !this.track || keyOf(previous) !== keyOf(this.track))
      this.nextTrack.discard();
    if (!this.track) return;
    this.shouldResumePlayback = !paused;
    this.lastKnownPlaybackPosition = startPosition;

    this.waitingForAccess = undefined;
    this.segmentClock.clear();

    try {
      await this.audio.prepare(Number(this.track.samplerate));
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
        ? await this.localFiles.url(
            this.track,
            this.playlist?.tracks ?? [this.track],
            () => this._dropUnreadable(),
          )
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
          void this.stream.recover(generation, true);
          return;
        }
        this._handlePlaybackError(error);
      });

    this._navigateToCurrentAlbum();
    this._scheduleTrackUpdate();
  }
  private _selectTrack(track: Track | null): Track | null {
    if (track) return track;
    if (!this.playlist) return null;
    return this._getTrackAtCurrentIndex() ?? null;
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
  private async _getTrackURL(server: string, track = this.track) {
    const url = track?.source?.url;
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
    this.position.save(startPosition, true);
    // files dropped just as this started are the current playlist by now
    const dropped = currentDroppedPlaylist();
    if (dropped && dropped !== playlist) return;
    await setCurrentPlaylist(playlist);

    const username = await getLastFMUserName();
    const trackInfo = await getTrackInfo(track, username);
    this.isLoved = trackInfo?.track?.userloved === '1';
    track.isLoved = this.isLoved;
  }
  private _handlePlaybackError(error: unknown) {
    console.error(error);
    telemetry.playback('Playback failed', this.audioElement, { error });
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
      this.stream.reset();
      const time = trackTime(track, player.currentTime);
      // a dropped file without a length in its tags: the audio knows it
      if (!track.duration && player.duration) {
        track.duration = Math.round(trackLength(track, player.duration) * 1000);
      }
      track.position = time * 1000;
      this.lastKnownPlaybackPosition = time;
      this.position.save(time);
      if (pastEnd(track, player.currentTime)) {
        this._onSegmentEnd();
        return;
      }
      if (!player.paused) this._prepareNext(track, time, player.duration);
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
      if (player.duration)
        showPosition(time, trackLength(track, player.duration));
    }
  }
  /** Near the end of a track, the next one loads, to follow without a pause. */
  private _prepareNext(track: Track, time: number, duration: number) {
    const length =
      Number.isFinite(duration) && duration > 0
        ? trackLength(track, duration)
        : track.duration / 1000;
    if (!length || length - time > PRELOAD_SECONDS) return;
    const next = this._upcoming();
    if (next) void this.nextTrack.prepare(next);
  }
  /**
   * The track after this one in the playlist, if it can load beforehand: not
   * a dropped file, which is there already, nor a track of the same file.
   */
  private _upcoming() {
    const { playlist, track } = this;
    if (!playlist || !track) return undefined;
    const index = (playlist.index ?? 0) + 1;
    if (index >= playlist.tracks.length) return undefined;
    const next = this._trackAt(index);
    if (!next || isLocalTrack(next) || !next.source?.url) return undefined;
    return sameFile(track, next) ? undefined : next;
  }
  _scrobble() {
    const track = this.track;
    if (!track || !shouldScrobble(track)) return;
    this.hasScrobbled = true;
    void this._sendScrobble(track, this.listenbrainzToken, this.isLoved);
  }
  /** Sends a play to the services, and tells the app it did. */
  private async _sendScrobble(
    track: Track,
    listenbrainzToken: string,
    loved: boolean,
  ) {
    await sendScrobble(track, listenbrainzToken, this.plugins.value);
    this.playback.value?.publishScrobble(track, loved);
  }
  /** Tells the system what plays. */
  _onloadstart() {
    const track = this.track;
    if (!track) return;
    this.publishedSecond = -1;
    navigator.mediaSession.metadata = mediaMetadata(track, this.art);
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
    this.stream.stopWatching();
    this._flushPosition();
    // the end of a track: the next one follows, or _next stops
    if (this.audioElement?.ended) return;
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
        this.stream.reset();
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
        void this.stream.recover(this.playbackGeneration, true);
        return;
      }
      player.play().catch(error => {
        if (player.error) {
          void this.stream.recover(this.playbackGeneration, true);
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
    const loaded = track && this.nextTrack.take(track);
    if (loaded) {
      this._switchTo(loaded, track);
      return;
    }
    this._play(0, track ?? null);
  }
  /**
   * The next track plays from the element that loaded it, at once; the
   * element that played lets go of its track. It plays in the audio graph
   * there is, also at another sample rate: a new one would need new
   * elements, and new elements wait for the next track again.
   */
  private _switchTo(audio: HTMLAudioElement, track: Track) {
    const previous = this.audioElement;
    const generation = ++this.playbackGeneration;
    this.deck = Number(audio.dataset.deck);
    this.position.closed = false;
    this.isStopped = false;
    this.stream.restart();
    this.track = track;
    this.shouldResumePlayback = true;
    this.lastKnownPlaybackPosition = 0;
    this.waitingForAccess = undefined;
    this.segmentClock.clear();
    this.audio.setGain(
      this.replayGainOn ? replayGain(this.playlist, track) : 0,
    );
    // at once: a skip stops the track before, and the next track will
    // load in this element
    if (previous && previous !== audio) release(previous);
    audio
      .play()
      .then(() => this._handlePlaybackStart(audio, 0))
      .catch(() => {
        // as usual after all
        if (generation === this.playbackGeneration) void this._play(0, track);
      });
    this._onloadstart();
    this._navigateToCurrentAlbum();
    this._scheduleTrackUpdate();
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
    this.position.save(0, true);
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
    this.localFiles.revoke();
    await this._play(position, replacement);
    if (!wasPlaying) this.audioElement?.pause();
  }
  private _animateTitles(direction: SlideDirection) {
    this.titleDirection = direction;
    this.titleKey++;
  }
  private _getTrackAtCurrentIndex(): Track | undefined {
    return this._trackAt(this.playlist?.index ?? 0);
  }
  /** The track at this place in the playlist, shuffled or not. */
  private _trackAt(index: number): Track | undefined {
    const playlist = this.playlist;
    if (!playlist) return undefined;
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
    this.nextTrack.discard();
    navigator.mediaSession.playbackState = 'none';
    playingAccentArt(null);
    this.playback.value?.stopped();
  }
  /**
   * Closes the player: stops playing, and resets the stored position, so the
   * playlist starts from the beginning of its track next time.
   */
  async _close() {
    this.position.closed = true;
    this.navigation.value?.setNowPlayingTitle({ title: null, artist: null });
    this._stop();
    await setCurrentTime(0);
  }
  /** The end of a segment, timed again whenever the audio's clock moves. */
  /** Where the audio is in the track; undefined when it has none yet. */
  private _currentTime() {
    const player = this.audioElement;
    return this.track && player?.src
      ? trackTime(this.track, player.currentTime)
      : undefined;
  }
  _onseeked() {
    this._rescheduleSegment();
    const position = this._currentTime();
    if (position !== undefined) this.playback.value?.publishSeek(position);
  }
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
      // the value, not the stored one: the equalizer page sends changes
      // before it stores them, so they are heard at once
      case 'eq':
        this._setEq(value);
        break;
      case 'balance':
        this.audio.setBalance(sanitizeBalance(value));
        break;
    }
  }
  /** The active preset to the audio graph, or nothing when it is off. */
  private _setEq(value: unknown) {
    const eq = sanitizeEqSettings(value);
    this.audio.setEq(eq.enabled ? activePreset(eq) : null);
  }
  async _setGain() {
    this.replayGainOn = !!(await getSettingByName('replaygain'));
    this.audio.setGain(
      this.replayGainOn ? replayGain(this.playlist, this.track) : 0,
    );
  }
  /** A handler for the events of the element that plays; the other loads. */
  private _own(handler: () => void) {
    return (event: Event) => {
      if (event.target === this.audioElement) handler();
    };
  }
  render() {
    const own = (handler: () => void) => this._own(handler);
    return renderPlayer({
      titleKey: this.titleKey,
      titleDirection: this.titleDirection,
      audioGeneration: this.audioGeneration,
      track: this.track,
      playlist: this.playlist,
      isPlaying: this.isPlaying,
      isLoved: this.isLoved,
      isShuffled: this.isShuffled,
      hasErrorWhilePlaying: this.hasErrorWhilePlaying,
      onEnded: own(() => this._onended()),
      onTimeUpdate: own(() => this._ontimeupdate()),
      onPlay: own(() => this._onplay()),
      onPause: own(() => this._onpause()),
      onProgress: own(() => this._onprogress()),
      onWaiting: own(() => this.stream.watch()),
      onError: event => {
        const audio = event.target as HTMLAudioElement;
        if (audio !== this.audioElement) {
          this.nextTrack.failed(audio);
          return;
        }
        if (this.shouldResumePlayback) {
          void this.stream.recover(this.playbackGeneration, true);
        }
      },
      onCanPlay: own(() => this.stream.reset()),
      onPlaying: own(() => {
        this.stream.reset();
        this._rescheduleSegment();
      }),
      onClockChange: own(() => this._rescheduleSegment()),
      onSeeked: own(() => this._onseeked()),
      onLoadStart: own(() => this._onloadstart()),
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
