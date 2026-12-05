import { LitElement } from 'lit';
import {
  customElement,
  property,
  query,
  queryAll,
  state,
} from 'lit/decorators.js';
import buttons from '../../styles/buttons';
import controls from '../../styles/controls';
import player from '../../styles/player';
import progress from '../../styles/progress-bar';
import responsive from '../../styles/responsive';
import smallMuted from '../../styles/small-muted';
import {
  navigationContext,
  playerContext,
  settingsContext,
} from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import type { SettingChange } from '../../services/settings-service';
import { animateCSS, animationCSS } from '../../utils/animations';
import {
  LIGHT,
  addCustomCss,
  currentBgColor,
  getColorsFromRGBWithBGColor,
  getDominantColorByURL,
  removeCustomCss,
} from '../../utils/colour';
import {
  announceNowPlaying,
  getLastFMUserName,
  getTrackInfo,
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
import { getSettingByName } from '../../utils/settings';
import { formatClock } from '../../utils/time';
import { renderPlayer } from './player-view';

const ONEMINUTE = 1 * 60 * 1000;
const FOURMINUTES = 4 * ONEMINUTE;
const STREAM_STALL_TIMEOUT_MS = 15000;
const MAX_STREAM_STALL_RECOVERIES = 2;

// How often (in seconds of playback) the resume position is written to
// IndexedDB. Pausing and leaving the page always write it.
const POSITION_PERSIST_INTERVAL = 5;

const PREGAIN = 11;
const TARGET_VOLUME = 0.89;

@customElement('lit-player')
export class Album extends LitElement {
  @property()
  route: string;
  @state()
  playlist: Playlist | undefined;
  track: Track | null;
  @state()
  isPlaying: boolean;
  @state()
  timePlayed: number;
  hasScrobbled: boolean;
  @state()
  isLoved: boolean;
  art: string;
  @state()
  isShuffled: boolean;
  bgColor: string;
  useDynamicAccentColor: boolean;
  gain: number;
  @state()
  hasErrorWhilePlaying: boolean;
  doNavigateToAlbum: boolean;
  @state()
  listenbrainzToken: string;
  @state()
  private audioGeneration: number;

  @query('audio')
  private audioElement!: HTMLAudioElement | null;
  @queryAll('h4, h5')
  private titleElements!: NodeListOf<HTMLElement>;

  private darkModeMediaQuery: MediaQueryList;
  private audioContext?: AudioContext;
  private audioSource?: MediaElementAudioSourceNode;
  private streamStallTimer?: number;
  private playbackGeneration = 0;
  private streamStallRecoveries = 0;
  private isRecoveringStream = false;
  private shouldResumePlayback = false;
  private lastKnownPlaybackPosition = 0;
  private lastPersistedPosition: number | undefined;
  private readonly playback = new ServiceConsumer(
    this,
    playerContext,
    (playback, signal) => {
      playback.setAudioSource(this.audioSource);
      playback.attachController(
        {
          startCurrentPlaylist: () => this._startCurrentPlaylist(),
          togglePlayPause: () => this._togglePlayPause(),
          toggleLoved: () => this._toggleLoved(),
          previous: () => void this._previous(),
          next: () => void this._next(),
          setPosition: seconds => void this._play(seconds),
          toggleShuffle: () => this._toggleShuffled(),
        },
        signal,
      );
    },
  );
  private readonly navigation = new ServiceConsumer(this, navigationContext);
  protected readonly settingsService = new ServiceConsumer(
    this,
    settingsContext,
    (settings, signal) => {
      settings.on('change', change => void this._toggleSetting(change), {
        signal,
      });
    },
  );

  static get styles() {
    return [
      animationCSS,
      progress,
      controls,
      responsive,
      buttons,
      player,
      smallMuted,
    ];
  }
  constructor() {
    super();
    this.route = '';
    this.track = null;
    this.isPlaying = false;
    this.timePlayed = 0;
    this.hasScrobbled = false;
    this.isLoved = false;
    this.art = '';
    this.isShuffled = false;
    this.useDynamicAccentColor = false;
    this.bgColor = LIGHT;
    this.darkModeMediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    this.gain = -9;
    this.hasErrorWhilePlaying = false;
    this.doNavigateToAlbum = false;
    this.listenbrainzToken = '';
    this.audioGeneration = 0;

    getCurrentPlaylist().then(playlist => {
      this.playlist = playlist;
      getCurrentTime().then(time => {
        this._play(Number(time || 0));
      });
    });

    getSettingByName('dynamicTheme').then(async dynamicTheme => {
      this.useDynamicAccentColor = !!dynamicTheme;
      if (this.useDynamicAccentColor) {
        this.bgColor = (await currentBgColor()) || '';
      }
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
    if ('mediaSession' in navigator) {
      navigator.mediaSession.setActionHandler('play', () => {
        this._togglePlayPause();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        this._togglePlayPause();
      });
      navigator.mediaSession.setActionHandler('stop', () => {
        this._stop();
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => {
        this._previous();
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        this._next();
      });
    }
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
    this.darkModeMediaQuery.addEventListener(
      'change',
      this._updateBgColorIfSystemTheme,
    );
    window.addEventListener('pagehide', this._flushPosition);
    document.addEventListener('visibilitychange', this._flushPosition);
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.darkModeMediaQuery.removeEventListener(
      'change',
      this._updateBgColorIfSystemTheme,
    );
    window.removeEventListener('pagehide', this._flushPosition);
    document.removeEventListener('visibilitychange', this._flushPosition);
    this._flushPosition();
    // Keep this.audioSource: an <audio> element can only get one source node.
    this.playback.value?.setAudioSource(undefined);
  }
  private _setAudioSource(source: MediaElementAudioSourceNode | undefined) {
    this.audioSource = source;
    this.playback.value?.setAudioSource(source);
  }
  private _persistPosition(position: number, force = false) {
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
    if (player && this.track) this._persistPosition(player.currentTime, true);
  };
  _startCurrentPlaylist() {
    getCurrentPlaylist().then(playlist => {
      this.playlist = playlist;
      this._play(0);
    });
  }
  async _play(startPosition = 0, track: Track | null = null) {
    const generation = ++this.playbackGeneration;
    this._resetStreamStallRecovery();
    this.isRecoveringStream = false;
    this.track = this._selectTrack(track);
    if (!this.track) return;
    this.shouldResumePlayback = true;
    this.lastKnownPlaybackPosition = startPosition;

    try {
      await this._prepareAudioContext(Number(this.track.samplerate));
    } catch (error) {
      this._handlePlaybackError(error);
      return;
    }

    const server = await getServer();
    if (!server) {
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
      url = await this._getTrackURL(server);
    } catch (error) {
      if (generation === this.playbackGeneration) {
        this._handlePlaybackError(error);
      }
      return;
    }
    if (generation !== this.playbackGeneration) return;
    player.src = url;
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
      source.connect(this.audioContext.destination);
      this._setAudioSource(source);
    }
    await this.audioContext.resume();
  }
  private _selectTrack(track: Track | null): Track | null {
    if (track) return track;
    if (!this.playlist) return null;
    return this._getTrackAtCurrentIndex() ?? null;
  }
  private async _getTrackURL(server: string) {
    const url = this.track?.source?.url;
    if (!url) throw new Error('The current track has no media source');
    const resource = await createMediaResource(server, url, 'browser');
    // The audio element GETs this capability URL; POST only creates it.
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
    player.currentTime = startPosition;
    this.lastKnownPlaybackPosition = startPosition;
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
    if (!track) return;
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
    this._next();
  }
  _ontimeupdate() {
    const track = this.track;
    if (!track) return;
    const player = this.audioElement;
    if (player) {
      this._resetStreamStallRecovery();
      track.position = player.currentTime * 1000;
      this.lastKnownPlaybackPosition = player.currentTime;
      this._persistPosition(player.currentTime);
      this.playback.value?.publishTrackUpdate({
        track: track,
        type: PLAY_PLAYER,
      });
      this.timePlayed = Math.floor(performance.now());
      if (!this.hasScrobbled && this.timePlayed > ONEMINUTE) {
        this._scrobble();
      }
      if ('setPositionState' in navigator.mediaSession && player.duration) {
        navigator.mediaSession.setPositionState({
          duration: player.duration,
          position: player.currentTime,
        });
      }
    }
  }
  _scrobble() {
    const track = this.track;
    if (!track) return;
    if (track.position > FOURMINUTES || track.position > track.duration / 2) {
      scrobbleTrack(track);
      if (this.listenbrainzToken) {
        scrobbleListenBrainzTrack(
          this.listenbrainzToken,
          {
            artist: track.trackArtist,
            title: track.title,
            album: track.album?.name ?? '',
            durationMs: track.duration,
          },
          Math.floor(Date.now()),
        );
      }
      this.hasScrobbled = true;
    }
  }
  _onloadstart() {
    const track = this.track;
    if (!track) return;
    // now that we have the art, we can set the media session
    let imageType;
    let artlocation;
    if (this.art) {
      imageType = this.art.split('.').pop();
      const url = this.art.split('https://');
      if (url.length > 1) {
        artlocation = `https://${url.pop()}`;
      }
    }
    if ('mediaSession' in navigator && imageType && artlocation) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.trackArtist,
        album: track.album?.name ?? '',
        artwork: [
          {
            src: artlocation,
            sizes: '1000x1000',
            type: `image/${imageType}`,
          },
        ],
      });
    }
  }
  _onplay() {
    const track = this.track;
    if (!track) return;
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
    });
    this.playback.value?.publishTrackChange({
      track: track,
      type: PLAY_PLAYER_START,
    });
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'playing';
    }
    this.navigation.value?.setNowPlayingTitle({
      title: track.title,
      artist: track.trackArtist,
    });
    animateCSS(this.titleElements, 'slideInUp');
  }
  _onpause() {
    const track = this.track;
    if (!track) return;
    this._clearStreamStallTimer();
    this._flushPosition();
    this.isPlaying = false;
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
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = 'paused';
    }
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
        // timeupdate re-renders while playing; this keeps the buffered bar
        // moving while paused too.
        this.requestUpdate();
      }
      if (player.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
        this._resetStreamStallRecovery();
      }
    }
  }
  private _scheduleStreamStallRecovery() {
    const player = this.audioElement;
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
    // always get current playlist from cache first before changing track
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
    animateCSS(this.titleElements, 'slideInDown');
    track.isPlaying = false;
    this._play(0, track);
  }
  async _next() {
    // always get current playlist from cache first before changing track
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
      const continuesPlay = await getSettingByName('continues');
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
    animateCSS(this.titleElements, 'slideInUp');
    this._play(0, track ?? null);
  }
  private _getTrackAtCurrentIndex(): Track | undefined {
    const playlist = this.playlist;
    if (!playlist) return undefined;
    const index = playlist.index ?? 0;
    if (!this.isShuffled) return playlist.tracks[index];
    this._shuffleCollection();
    return playlist.tracks[playlist.shuffledIndices?.[index] ?? 0];
  }
  _stop() {
    const player = this.audioElement;
    const track = this.playlist?.tracks[this.playlist.index ?? 0];
    if (track) track.isPlaying = false;
    this.shouldResumePlayback = false;
    if (player) {
      player.pause();
    }
    this.playback.value?.stopped();
  }
  _setPosition(e: MouseEvent | TouchEvent) {
    const track = this.track;
    if (!track) return;
    const clientX =
      'changedTouches' in e ? e.changedTouches[0].clientX : e.clientX;
    const perc = clientX / (e.currentTarget as HTMLElement).clientWidth;
    const pos = (track.duration / 1000) * perc;
    this._play(pos);
  }
  // Only feeds the cursor position to CSS; the hover marker, tooltip and their
  // visibility are styled in styles/player.ts.
  _setHoverPosition(e: PointerEvent) {
    const track = this.track;
    if (!track) return;
    const bar = e.currentTarget as HTMLElement;
    const { left, width } = bar.getBoundingClientRect();
    const perc = Math.min(Math.max((e.clientX - left) / width, 0), 1);
    bar.style.setProperty('--hover-x', `${perc * 100}%`);
    bar.dataset.hoverTime = formatClock(track.duration * perc, track.duration);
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
    getDominantColorByURL(this.art, rgba => {
      const colours = getColorsFromRGBWithBGColor(rgba, this.bgColor);
      this.playback.value?.setAccentColor(colours.text);
      addCustomCss(colours);
    });
  }
  async _toggleSetting({ setting, value }: SettingChange) {
    switch (setting) {
      case 'theme':
        this.bgColor = (await currentBgColor()) || '';
        if (this.useDynamicAccentColor) {
          this._setDynamicAccentColor();
        }
        break;
      case 'dynamicTheme':
        this.useDynamicAccentColor = value;
        this.bgColor = (await currentBgColor()) || '';
        if (this.useDynamicAccentColor) {
          this._setDynamicAccentColor();
        } else {
          removeCustomCss();
        }
        break;
      case 'replaygain':
        this._setGain();
        break;
      case 'followTrack':
        this.doNavigateToAlbum = value;
        break;
    }
  }
  async _setGain() {
    await getSettingByName('replaygain').then(async applyGain => {
      if (!applyGain) this.gain = 0;
      if (applyGain) {
        if (this.playlist?.type === 'album') {
          this.gain = this.track?.album?.albumGain || -PREGAIN;
        } else {
          this.gain = this.track?.trackGain || -PREGAIN;
        }
      }
      const player = this.audioElement;
      if (player) {
        player.volume = 1;
        if (this.gain) {
          let newVolume = Math.pow(100, this.gain / 128) * TARGET_VOLUME;
          // I'm cheating a bit.
          if (newVolume > 1) newVolume = 1;
          player.volume = newVolume;
        }
      }
      return true;
    });
  }
  private _updateBgColorIfSystemTheme = async () => {
    const theme = await getSettingByName('theme');
    if (theme === 'system') {
      this.bgColor = (await currentBgColor()) || '';
      if (this.useDynamicAccentColor) {
        this._setDynamicAccentColor();
      }
    }
  };
  render() {
    return renderPlayer({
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
      },
      onLoadStart: () => this._onloadstart(),
      onSeek: event => this._setPosition(event as MouseEvent),
      onSeekHover: event => this._setHoverPosition(event),
      onPrevious: () => this._previous(),
      onTogglePlayPause: () => this._togglePlayPause(),
      onNext: () => this._next(),
      onToggleLoved: () => this._toggleLoved(),
      onToggleShuffled: () => this._toggleShuffled(),
      onArt: event => this._setArt(event),
    });
  }
}
