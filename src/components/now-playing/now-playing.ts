import { LitElement } from 'lit';
import {
  customElement,
  property,
  query,
  queryAll,
  state,
} from 'lit/decorators.js';
import type AudioMotionAnalyzer from 'audiomotion-analyzer';
import buttons from '../../styles/buttons';
import container from '../../styles/container';
import controls from '../../styles/controls';
import nowPlaying from '../../styles/now-playing';
import progress from '../../styles/progress-bar';
import smallMuted from '../../styles/small-muted';
import { playerContext, settingsContext } from '../../services/contexts';
import type {
  AccentColor,
  PlayerTrackUpdate,
} from '../../services/player-service';
import { ServiceConsumer } from '../../services/service-consumer';
import type { SettingChange } from '../../services/settings-service';
import { animateCSS, animationCSS } from '../../utils/animations';
import {
  PAUSE_PLAYER,
  PLAY_PLAYER_START,
  getCurrentPlaylist,
  setCurrentPlaylist,
  type Playlist,
} from '../../utils/player';
import { getSettingByName } from '../../utils/settings';
import { isFling, SwipeRecognizer, type SwipeEnd } from '../../utils/swipe';
import type { AlbumArt } from '../album-art/album-art';
import { renderNowPlaying } from './now-playing-view';
import type { Track } from '../musicdb';

@customElement('now-playing')
export class NowPlaying extends LitElement {
  @query('#visualisation')
  private visualisationCanvas!: HTMLCanvasElement | null;
  @query('.time')
  private timeElement!: HTMLElement | null;
  @query('.progress')
  private progressElement!: HTMLElement | null;
  @queryAll('h4, h5')
  private titleElements!: NodeListOf<HTMLElement>;
  @queryAll('.previous-album-art')
  private previousArtElements!: NodeListOf<HTMLElement>;
  @queryAll('.current-album-art')
  private currentArtElements!: NodeListOf<HTMLElement>;
  @queryAll('.next-album-art')
  private nextArtElements!: NodeListOf<HTMLElement>;
  @query('dialog')
  private dialog!: HTMLDialogElement | null;
  @queryAll('album-art')
  private albumArtElements!: NodeListOf<AlbumArt>;
  @property()
  route: string;
  @property({ type: Boolean })
  hasError: boolean;
  @state()
  track: Track | null;
  @state()
  isShuffled: boolean;
  @state()
  hasCanvas: boolean;
  @state()
  smallArt: boolean;
  @state()
  classicVis: boolean;
  accentColor: AccentColor | undefined;
  @state()
  isBottomShown: boolean;
  /** How far the playlist is up (0–1) while it follows a finger. */
  @state()
  private playlistProgress: number | undefined;
  /** Horizontal offset (px) of the album art strip while swiped or sliding. */
  @state()
  private artOffset: number | undefined;
  /** The art strip animates to `artOffset` instead of following a finger. */
  @state()
  private artSettling = false;
  private playlistFrom = 0;
  private artWidth = 0;
  /** A sideways swipe on the art that is claimed but does nothing. */
  private artSwipeLocked = false;
  /**
   * After a slide, the track that was swiped away. The player keeps
   * reporting it until the new track actually plays; those reports are
   * ignored so the art doesn't jump back.
   */
  private leftTrackId: string | undefined;
  private leftTrackTimer: number | undefined;
  @state()
  playlist: Playlist | null;
  visualizer: AudioMotionAnalyzer | undefined;
  private visualizeTimer: number | undefined;
  private visualizeGeneration = 0;
  private readonly playback = new ServiceConsumer(
    this,
    playerContext,
    (playback, signal) => {
      this.track = playback.currentTrack ?? this.track;
      this.isShuffled = playback.isShuffled;
      this.hasError = playback.hasError;
      this.accentColor = playback.accentColor ?? this.accentColor;
      playback.on(
        'shuffle-change',
        ({ isShuffled }) => (this.isShuffled = isShuffled),
        { signal },
      );
      playback.on(
        'accent-color-change',
        ({ color }) => this._doAccentColor(color),
        { signal },
      );
      playback.on(
        'error-change',
        ({ hasError }) => (this.hasError = hasError),
        {
          signal,
        },
      );
      playback.on('track-update', update => void this._update(update), {
        signal,
      });
    },
  );
  protected readonly settingsService = new ServiceConsumer(
    this,
    settingsContext,
    (settings, signal) => {
      settings.on('change', change => this._doToggleSetting(change), {
        signal,
      });
    },
  );

  static get styles() {
    return [
      animationCSS,
      container,
      progress,
      buttons,
      controls,
      nowPlaying,
      smallMuted,
    ];
  }
  constructor() {
    super();
    this.route = '';
    this.isShuffled = false;
    this.hasCanvas = false;
    this.smallArt = false;
    this.classicVis = false;
    this.isBottomShown = false;
    this.playlist = null;
    this.track = null;
    this.hasError = false;
    Promise.all([
      getSettingByName('visual'),
      getSettingByName('classicVis'),
      getSettingByName('smallArt'),
    ]).then(([hasVisual, classicVis, smallArt]) => {
      this.hasCanvas = !!hasVisual;
      this.classicVis = !!classicVis;
      this.smallArt = !!smallArt;
      void this._visualizeWhenReady();
    });
    this._updatePlaylist();
  }
  connectedCallback() {
    super.connectedCallback();
    void this._visualizeWhenReady();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this._resetArt();
    this._clearLeftTrack();
    if (this.visualizeTimer !== undefined) {
      window.clearTimeout(this.visualizeTimer);
      this.visualizeTimer = undefined;
    }
    this.visualizeGeneration++;
    this.visualizer?.destroy();
    this.visualizer = undefined;
  }
  _doAccentColor(accentColor: AccentColor) {
    this.accentColor = accentColor;
    if (this.hasCanvas) {
      this._doApplyAccentColorToVisualizer();
    }
  }
  _doApplyAccentColorToVisualizer() {
    if (this.classicVis) return;
    const color = this.accentColor || {
      r: 0,
      g: 110,
      b: 205,
    };
    // register new gradient based on the current accentColor
    this.visualizer?.registerGradient('accentColor', {
      bgColor: 'transparent',
      dir: 'h',
      colorStops: [`rgb(${color.r}, ${color.g}, ${color.b})`],
    });
    // and apply it
    this.visualizer?.setOptions({
      gradient: 'accentColor',
    });
  }
  _doToggleSetting(setting: SettingChange) {
    if (setting.setting === 'smallArt') {
      this.smallArt = setting.value;
    }
    if (setting.setting === 'visual') {
      this.hasCanvas = setting.value;
      void this._visualizeWhenReady();
    }
    if (setting.setting === 'classicVis') {
      this.classicVis = setting.value;
      void this._visualizeWhenReady();
    }
  }
  async _visualize() {
    const generation = ++this.visualizeGeneration;
    this.visualizer?.destroy();
    this.visualizer = undefined;
    if (!this.hasCanvas) return;
    const canvas = this.visualisationCanvas;
    if (!canvas) return;
    const source = this.playback.value?.audioSource;
    if (!source) return;

    await this._createVisualizer(canvas, source, generation);
  }
  private async _createVisualizer(
    canvas: HTMLCanvasElement,
    source: MediaElementAudioSourceNode,
    generation: number,
  ) {
    const { default: AudioMotionAnalyzer } =
      await import('audiomotion-analyzer');
    if (
      generation !== this.visualizeGeneration ||
      !this.isConnected ||
      !this.hasCanvas ||
      canvas !== this.visualisationCanvas
    ) {
      return;
    }

    this.visualizer = new AudioMotionAnalyzer(canvas, {
      source,
      ...this._getVisualizerOptions(),
    });
    if (!this.classicVis) this._doApplyAccentColorToVisualizer();
  }
  private async _visualizeWhenReady() {
    await this.updateComplete;
    if (!this.isConnected) return;

    if (this.visualizeTimer !== undefined) {
      window.clearTimeout(this.visualizeTimer);
      this.visualizeTimer = undefined;
    }
    if (!this.hasCanvas) {
      this.visualizeGeneration++;
      this.visualizer?.destroy();
      this.visualizer = undefined;
      return;
    }

    this.visualizeTimer = window.setTimeout(() => {
      this.visualizeTimer = undefined;
      if (this.isConnected) {
        this._visualize().catch(error => {
          console.error('Unable to initialize audio visualizer:', error);
        });
      }
    }, 100);
  }
  private _getVisualizerOptions() {
    return {
      alphaBars: !this.classicVis,
      bgAlpha: 0,
      channelLayout: 'single' as const,
      colorMode: this.classicVis ? 'gradient' : 'bar-level',
      gradient: this.classicVis ? 'classic' : 'steelblue',
      ledBars: this.classicVis,
      mode: this.classicVis ? 5 : 4,
      smoothing: 0.7,
      overlay: true,
      connectSpeakers: false,
      showPeaks: true,
      showScaleX: false,
      showScaleY: false,
      reflexRatio: this.classicVis ? 0.035 : 0,
      maxFPS: 60,
      maxDecibels: -27,
    } as const;
  }
  async _updatePlaylist() {
    const playlist = (await getCurrentPlaylist()) ?? null;
    playlist?.tracks?.forEach((track, index) => {
      if (track.id === this.track?.id) {
        playlist.tracks[index] = this.track;
      } else {
        this._resetTrack(track);
      }
    });
    this.playlist = playlist;
  }
  /**
   * The track `offset` places away from the current one, in play order (the
   * shuffled order when shuffling), or undefined when there is none.
   */
  private _getNeighbour(offset: -1 | 1): Track | undefined {
    const playlist = this.playlist;
    const track = this.track;
    if (!playlist || !track) return undefined;
    // the shuffled order is unknown until the player has made it
    if (this.isShuffled && !playlist.shuffledIndices) return undefined;
    const order = this.isShuffled
      ? (playlist.shuffledIndices ?? []).map(index => playlist.tracks[index])
      : playlist.tracks;
    let position = playlist.index ?? 0;
    // the stored position can lag behind or be off; find the track instead
    if (order[position]?.id !== track.id) {
      position = order.findIndex(item => item?.id === track.id);
    }
    if (position === -1) return undefined;
    return order[position + offset];
  }
  async _update({ track, type }: PlayerTrackUpdate) {
    if (this.leftTrackId !== undefined) {
      if (track?.id === this.leftTrackId) return;
      this._clearLeftTrack();
    }
    if (track?.id !== this.track?.id) this._resetArt();
    this.track = track;
    if (type === PLAY_PLAYER_START || type === PAUSE_PLAYER) {
      await this._updatePlaylist();
    }
    this.requestUpdate();
    if (type === PLAY_PLAYER_START) {
      void this._visualizeWhenReady();
    }
  }
  _resetTrack(track: Track) {
    const tmp = track;
    tmp.isPlaying = false;
    tmp.isPaused = false;
    return tmp;
  }
  _setPosition(e: MouseEvent | TouchEvent) {
    if (!this.track) return;
    const left =
      'changedTouches' in e ? e.changedTouches[0].clientX : e.clientX;
    const time = 20 + (this.timeElement?.clientWidth ?? 0); // padding
    const width = this.progressElement?.clientWidth;
    const perc = width ? (left - time) / width : 0;
    const pos = Math.abs((this.track.duration / 1000) * perc);
    this.playback.value?.setPosition(pos);
  }
  _previous() {
    if (this._canSlide('previous')) return void this._slideArt('previous');
    animateCSS(this.titleElements, 'slideInDown');
    animateCSS(this.currentArtElements, 'fadeIn');
    this.playback.value?.previous();
  }
  _togglePlayPause() {
    if (this.track?.isPaused) {
      animateCSS(this.titleElements, 'slideInUp');
    }
    this.playback.value?.togglePlayPause();
  }
  _next() {
    if (this._canSlide('next')) return void this._slideArt('next');
    animateCSS(this.titleElements, 'slideInUp');
    animateCSS(this.currentArtElements, 'fadeIn');
    this.playback.value?.next();
  }
  async _setPlaylist(track: Track) {
    const playlist = this.playlist;
    if (!playlist) return;
    let startIndex = 0;
    playlist.tracks.forEach((t, index) => {
      if (t.id === track.id) {
        startIndex = index;
      } else {
        t.isPlaying = false;
        t.isPaused = false;
      }
    });
    playlist.index = startIndex;
    await setCurrentPlaylist(playlist);
    this.playback.value?.startCurrentPlaylist();
    this.requestUpdate();
  }
  _toggleLoved() {
    this.playback.value?.toggleLoved();
  }
  _toggleShuffle() {
    this.playback.value?.toggleShuffle();
  }
  _toggleView() {
    this.isBottomShown = !this.isBottomShown;
  }
  // ----- playlist: follows the finger up and down -----

  /** Distance (px) the top part travels between hidden and shown. */
  private get playlistTravel() {
    return Math.max(window.innerHeight - 135, 1);
  }
  private _startPlaylistDrag() {
    this.playlistFrom = this.isBottomShown ? 1 : 0;
  }
  private _movePlaylist(dy: number) {
    const progress = this.playlistFrom - dy / this.playlistTravel;
    this.playlistProgress = Math.min(1, Math.max(0, progress));
  }
  private _endPlaylistDrag({ vy }: SwipeEnd) {
    const progress = this.playlistProgress ?? this.playlistFrom;
    this.playlistProgress = undefined;
    this.isBottomShown = Math.abs(vy) >= 0.3 ? vy < 0 : progress >= 0.5;
  }

  // ----- album art: previous / next strip follows the finger -----

  private _artElement(position: 'previous' | 'current' | 'next') {
    const elements = {
      previous: this.previousArtElements,
      current: this.currentArtElements,
      next: this.nextArtElements,
    }[position];
    return elements?.[0];
  }
  /** The neighbouring art is rendered and visible (mobile, big art). */
  private _canSlide(direction: 'previous' | 'next') {
    return (
      !this.artSettling &&
      // the player hasn't caught up with the previous slide yet
      this.leftTrackId === undefined &&
      (this._artElement(direction)?.getClientRects().length ?? 0) > 0
    );
  }
  private _moveArt(dx: number) {
    const direction = dx > 0 ? 'previous' : 'next';
    // rubber band when there is nothing to swipe to
    this.artOffset = this._canSlide(direction) ? dx : dx / 4;
  }
  private _endArtDrag(end: SwipeEnd) {
    const direction = end.dx > 0 ? 'previous' : 'next';
    const flung = isFling(end, 'x', this.artWidth / 3);
    if (flung && this._canSlide(direction)) {
      void this._slideArt(direction);
      return;
    }
    this._settleArt(0, () => this._resetArt());
    // no neighbour on screen (wide layout, end of the playlist): still skip
    if (flung) direction === 'previous' ? this._previous() : this._next();
  }
  /** Animates the strip to `offset`, then calls `done`. */
  private _settleArt(offset: number, done: () => void) {
    this.artSettling = true;
    this.artOffset = offset;
    const current = this._artElement('current');
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      current?.removeEventListener('transitionend', finish);
      done();
    };
    current?.addEventListener('transitionend', finish);
    // reduced motion or an interrupted transition never fires transitionend
    window.setTimeout(finish, 350);
  }
  /** Slides the neighbouring art in, then switches track. */
  private async _slideArt(direction: 'previous' | 'next') {
    this.artWidth = this._artElement('current')?.offsetWidth || this.artWidth;
    this._settleArt(
      direction === 'next' ? -this.artWidth : this.artWidth,
      () => {
        const target = this._getNeighbour(direction === 'next' ? 1 : -1);
        if (target && this.track) {
          // show the track we slid to right away: the player only reports
          // it once the audio plays, which can take a while
          this._clearLeftTrack();
          this.leftTrackId = this.track.id;
          // the player gets the last word if the new track never starts
          this.leftTrackTimer = window.setTimeout(
            () => this._clearLeftTrack(),
            10_000,
          );
          this.track = target;
        }
        this._resetArt();
        animateCSS(
          this.titleElements,
          direction === 'next' ? 'slideInUp' : 'slideInDown',
        );
        if (direction === 'next') this.playback.value?.next();
        else this.playback.value?.previous();
      },
    );
  }
  private _resetArt() {
    this.artOffset = undefined;
    this.artSettling = false;
  }
  private _clearLeftTrack() {
    window.clearTimeout(this.leftTrackTimer);
    this.leftTrackTimer = undefined;
    this.leftTrackId = undefined;
  }

  /**
   * Album art: sideways drags the previous / next art along, up or down drags
   * the playlist. It claims both axes, so it never opens the menu.
   */
  private readonly artSwipe = new SwipeRecognizer({
    accept: ({ axis }) => {
      if (axis === 'y') {
        this._startPlaylistDrag();
        return true;
      }
      this.artWidth = this._artElement('current')?.offsetWidth ?? 0;
      // still claimed while busy, so the swipe doesn't open the menu instead
      this.artSwipeLocked = this.artSettling || this.leftTrackId !== undefined;
      return true;
    },
    move: ({ axis, dx, dy }) => {
      if (axis === 'y') this._movePlaylist(dy);
      else if (!this.artSwipeLocked) this._moveArt(dx);
    },
    end: end => {
      if (end.axis === 'y') this._endPlaylistDrag(end);
      else if (!this.artSwipeLocked) this._endArtDrag(end);
    },
    cancel: () => {
      this.playlistProgress = undefined;
      if (this.artOffset !== undefined && !this.artSettling) this._resetArt();
    },
  });
  /** Controls: only up / down; sideways swipes still open the menu. */
  private readonly controlsSwipe = new SwipeRecognizer({
    accept: ({ axis }) => {
      if (axis !== 'y') return false;
      this._startPlaylistDrag();
      return true;
    },
    move: ({ dy }) => this._movePlaylist(dy),
    end: end => this._endPlaylistDrag(end),
    cancel: () => {
      this.playlistProgress = undefined;
    },
  });
  _openModal() {
    this.dialog?.showModal();
  }
  _closeModal() {
    this.dialog?.close();
  }
  async updated() {
    const albumArtElements = this.albumArtElements;
    albumArtElements?.forEach(albumArt => {
      if (albumArt.offsetWidth && albumArt.dimension !== albumArt.offsetWidth) {
        albumArt.setAttribute('dimension', String(albumArt.offsetWidth));
      }
    });
  }
  render() {
    return renderNowPlaying({
      track: this.track,
      previousTrack: this._getNeighbour(-1),
      nextTrack: this._getNeighbour(1),
      playlistProgress: this.playlistProgress,
      artOffset: this.artOffset,
      artSettling: this.artSettling,
      hasCanvas: this.hasCanvas,
      smallArt: this.smallArt,
      classicVis: this.classicVis,
      isBottomShown: this.isBottomShown,
      hasError: this.hasError,
      playlist: this.playlist,
      isShuffled: this.isShuffled,
      artSwipe: this.artSwipe,
      controlsSwipe: this.controlsSwipe,
      onSeek: event => this._setPosition(event),
      onOpenModal: () => this._openModal(),
      onCloseModal: () => this._closeModal(),
      modalDimension: Math.min(window.innerHeight, window.innerWidth) - 200,
      onPrevious: () => this._previous(),
      onTogglePlayPause: () => this._togglePlayPause(),
      onNext: () => this._next(),
      onToggleView: () => this._toggleView(),
      onToggleLoved: () => this._toggleLoved(),
      onToggleShuffle: () => this._toggleShuffle(),
      onSetPlaylist: track => this._setPlaylist(track),
    });
  }
}
