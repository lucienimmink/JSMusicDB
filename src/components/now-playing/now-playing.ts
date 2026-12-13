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
import frostedGlass from '../../styles/frosted-glass';
import nowPlaying from '../../styles/now-playing';
import progress from '../../styles/progress-bar';
import seekbar from '../../styles/seekbar';
import smallMuted from '../../styles/small-muted';
import trackList from '../../styles/track-list';
import motion from '../../styles/motion';
import { playerContext, settingsContext } from '../../services/contexts';
import type { PlayerTrackUpdate } from '../../services/player-service';
import { ServiceConsumer } from '../../services/service-consumer';
import type { SettingChange } from '../../services/settings-service';
import { type SlideDirection } from '../../utils/animations';
import {
  PAUSE_PLAYER,
  PLAY_PLAYER_START,
  getCurrentPlaylist,
  setCurrentPlaylist,
  type Playlist,
} from '../../utils/player';
import { getSettingByName } from '../../utils/settings';
import { seekFraction, setSeekHover } from '../../utils/seekbar';
import { isFling, SwipeRecognizer, type SwipeEnd } from '../../utils/swipe';
import type { AlbumArt } from '../album-art/album-art';
import { startViewTransition } from '../../utils/view-transitions';
import { renderNowPlaying } from './now-playing-view';
import type { Track } from '../musicdb';

@customElement('now-playing')
export class NowPlaying extends LitElement {
  @state()
  private titleKey = 0;
  private titleDirection: SlideDirection = 'up';
  @state()
  private artFadeKey = 0;
  @query('#visualisation')
  private visualisationCanvas!: HTMLCanvasElement | null;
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
  @state()
  isBottomShown: boolean;
  @state()
  private playlistProgress: number | undefined;
  @state()
  private artOffset: number | undefined;
  @state()
  private artSettling = false;
  private playlistFrom = 0;
  private artWidth = 0;
  private artSwipeLocked = false;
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
      playback.on(
        'shuffle-change',
        ({ isShuffled }) => (this.isShuffled = isShuffled),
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
      container,
      progress,
      seekbar,
      buttons,
      controls,
      frostedGlass,
      trackList,
      nowPlaying,
      smallMuted,
      motion,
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
    this.addEventListener('transitionend', this._onAccentChange);
    void this._visualizeWhenReady();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener('transitionend', this._onAccentChange);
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
  private _onAccentChange = (event: TransitionEvent) => {
    if (event.target !== this || event.propertyName !== 'accent-color') return;
    this._doApplyAccentColorToVisualizer();
  };
  _doApplyAccentColorToVisualizer() {
    if (this.classicVis) return;
    const color = getComputedStyle(this).accentColor;
    this.visualizer?.registerGradient('accentColor', {
      bgColor: 'transparent',
      dir: 'h',
      colorStops: [color],
    });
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
      maxDecibels: -20.5,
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
  private _getNeighbour(offset: -1 | 1): Track | undefined {
    const playlist = this.playlist;
    const track = this.track;
    if (!playlist || !track) return undefined;
    if (this.isShuffled && !playlist.shuffledIndices) return undefined;
    const order = this.isShuffled
      ? (playlist.shuffledIndices ?? []).map(index => playlist.tracks[index])
      : playlist.tracks;
    let position = playlist.index ?? 0;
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
    const point = 'changedTouches' in e ? e.changedTouches[0] : e;
    const perc = seekFraction(point, e.currentTarget as HTMLElement);
    this.playback.value?.setPosition((this.track.duration / 1000) * perc);
  }
  _setHoverPosition(e: PointerEvent) {
    if (this.track) setSeekHover(e, this.track.duration);
  }
  _previous() {
    if (this._canSlide('previous')) return void this._slideArt('previous');
    this._animateTitles('down');
    this.artFadeKey++;
    this.playback.value?.previous();
  }
  _togglePlayPause() {
    if (this.track?.isPaused) {
      this._animateTitles('up');
    }
    this.playback.value?.togglePlayPause();
  }
  _next() {
    if (this._canSlide('next')) return void this._slideArt('next');
    this._animateTitles('up');
    this.artFadeKey++;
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

  /** How far the playlist slides: the page's height (under the header bar,
   * above the view switcher bar on phones) less the 85px left showing. */
  private get playlistTravel() {
    const height =
      this.shadowRoot?.querySelector('.wrapper')?.clientHeight ??
      window.innerHeight - 50;
    return Math.max(height - 85, 1);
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

  private _artElement(position: 'previous' | 'current' | 'next') {
    const elements = {
      previous: this.previousArtElements,
      current: this.currentArtElements,
      next: this.nextArtElements,
    }[position];
    return elements?.[0];
  }
  private _canSlide(direction: 'previous' | 'next') {
    return (
      !this.artSettling &&
      this.leftTrackId === undefined &&
      (this._artElement(direction)?.getClientRects().length ?? 0) > 0
    );
  }
  private _moveArt(dx: number) {
    const direction = dx > 0 ? 'previous' : 'next';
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
    if (flung) direction === 'previous' ? this._previous() : this._next();
  }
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
    window.setTimeout(finish, 350);
  }
  private async _slideArt(direction: 'previous' | 'next') {
    this.artWidth = this._artElement('current')?.offsetWidth || this.artWidth;
    this._settleArt(
      direction === 'next' ? -this.artWidth : this.artWidth,
      () => {
        const target = this._getNeighbour(direction === 'next' ? 1 : -1);
        if (target && this.track) {
          this._clearLeftTrack();
          this.leftTrackId = this.track.id;
          this.leftTrackTimer = window.setTimeout(
            () => this._clearLeftTrack(),
            10_000,
          );
          this.track = target;
        }
        this._resetArt();
        this._animateTitles(direction === 'next' ? 'up' : 'down');
        if (direction === 'next') this.playback.value?.next();
        else this.playback.value?.previous();
      },
    );
  }
  private _animateTitles(direction: SlideDirection) {
    this.titleDirection = direction;
    this.titleKey++;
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

  private readonly artSwipe = new SwipeRecognizer({
    accept: ({ axis }) => {
      if (axis === 'y') {
        this._startPlaylistDrag();
        return true;
      }
      this.artWidth = this._artElement('current')?.offsetWidth ?? 0;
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
  /*
   * The art grows into the large art in the dialog, and back. The dialog
   * opens and closes inside the view transition, so its art has the
   * album-art name only in the new snapshot on opening, and only in the old
   * one on closing; the art it grows from gives up the name while it is
   * open (see the styles).
   */
  /** Resolves once the playing track's art is drawn, or at once without. */
  async artShown(): Promise<void> {
    await this.updateComplete;
    await this.renderRoot
      .querySelector<AlbumArt>('.current-album-art album-art')
      ?.shown();
  }
  _openModal() {
    const dialog = this.dialog;
    if (!dialog || dialog.open) return;
    startViewTransition(() => dialog.showModal());
  }
  _closeModal() {
    const dialog = this.dialog;
    if (!dialog?.open) return;
    startViewTransition(() => dialog.close());
  }
  private _cancelModal(event: Event) {
    event.preventDefault();
    this._closeModal();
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
      titleKey: this.titleKey,
      titleDirection: this.titleDirection,
      artFadeKey: this.artFadeKey,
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
      onSeekHover: event => this._setHoverPosition(event),
      onOpenModal: () => this._openModal(),
      onCloseModal: () => this._closeModal(),
      onCancelModal: event => this._cancelModal(event),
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
