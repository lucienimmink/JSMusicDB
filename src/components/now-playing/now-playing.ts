import { LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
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
} from '../../utils/player';
import { getSettingByName } from '../../utils/settings';
import { renderNowPlaying } from './now-playing-view';

@customElement('now-playing')
export class NowPlaying extends LitElement {
  @property()
  route: string;
  @property({ type: Boolean })
  hasError: boolean;
  @state()
  track: any;
  @state()
  isShuffled: boolean;
  @state()
  hasCanvas: boolean;
  @state()
  smallArt: boolean;
  @state()
  classicVis: boolean;
  analyzer: any;
  accentColor: any;
  @state()
  isBottomShown: boolean;
  @state()
  playlist: any;
  _analyzer: any;
  _dataArray: any;
  _hearableBars: any;
  _player: any;
  touchstartX: number;
  touchstartY: number;
  visualizer: AudioMotionAnalyzer | undefined;
  private visualizeTimer: number | undefined;
  private visualizeGeneration = 0;
  private readonly playback = new ServiceConsumer(
    this,
    playerContext,
    (playback, signal) => {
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
    this.hasError = false;
    // @ts-ignore
    this.track = window._track;
    // @ts-ignore
    this._player = window._player;
    // @ts-ignore
    this.accentColor = window._accentColour;
    this.touchstartX = 0;
    this.touchstartY = 0;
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
  async connectedCallback() {
    super.connectedCallback();
    // @ts-ignore
    this.track = window._track;
    void this._visualizeWhenReady();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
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
    const canvas =
      this.shadowRoot?.querySelector<HTMLCanvasElement>('#visualisation');
    if (!canvas) return;
    const source = this._getAudioSource();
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
      canvas !== this.shadowRoot?.querySelector('#visualisation')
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
  private _getAudioSource(): MediaElementAudioSourceNode | null {
    const appWindow = window as Window & {
      _source?: MediaElementAudioSourceNode;
      _player?: HTMLAudioElement;
    };
    if (appWindow._source) return appWindow._source;
    if (!appWindow._player) return null;

    return null;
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
    const playlist: any = await getCurrentPlaylist();
    playlist?.tracks?.forEach((track: any, index: number) => {
      if (track.id === this.track?.id) {
        playlist.tracks[index] = this.track;
      } else {
        this._resetTrack(track);
      }
    });
    this.playlist = playlist;
  }
  private _getPreviousTrack() {
    const currentIndex = this.playlist?.tracks.lastIndexOf(this.track) || 0;
    if (currentIndex > 0) {
      return this.playlist?.tracks[currentIndex - 1];
    }
    return this.track;
  }
  private _getNextTrack() {
    return this.track;
  }
  async _update({ track, type }: PlayerTrackUpdate) {
    this.track = track;
    if (type === PLAY_PLAYER_START || type === PAUSE_PLAYER) {
      await this._updatePlaylist();
    }
    this.requestUpdate();
    if (type === PLAY_PLAYER_START) {
      void this._visualizeWhenReady();
    }
  }
  _resetTrack(track: any) {
    const tmp = track;
    tmp.isPlaying = false;
    tmp.isPaused = false;
    return tmp;
  }
  _setPosition(e: any) {
    const clientX = e.clientX || e.changedTouches[0].clientX;
    const left = clientX;
    let time = 20; // padding
    // @ts-ignore
    time = time + this.shadowRoot?.querySelector('.time')?.clientWidth;
    const perc =
      (left - time) /
        // @ts-ignore
        this.shadowRoot?.querySelector('.progress')?.clientWidth || 0;
    const pos = Math.abs((this.track.duration / 1000) * perc);
    this.playback.value?.setPosition(pos);
    // TODO: check if pos works
  }
  _previous() {
    animateCSS(this.shadowRoot?.querySelectorAll('h4, h5'), 'slideInDown');
    animateCSS(
      this.shadowRoot?.querySelectorAll('.previous-album-art'),
      'slideInLeft',
    );
    animateCSS(
      this.shadowRoot?.querySelectorAll('.current-album-art'),
      'fadeIn',
    );
    this.playback.value?.previous();
  }
  _togglePlayPause() {
    if (this.track.isPaused) {
      animateCSS(this.shadowRoot?.querySelectorAll('h4, h5'), 'slideInUp');
    }
    this.playback.value?.togglePlayPause();
  }
  _next() {
    animateCSS(this.shadowRoot?.querySelectorAll('h4, h5'), 'slideInUp');
    animateCSS(
      this.shadowRoot?.querySelectorAll('.next-album-art'),
      'slideInRight',
    );
    this.playback.value?.next();
  }
  async _setPlaylist(track: any) {
    let startIndex = 0;
    this.playlist.tracks.forEach((t: any, index: number) => {
      if (t.id === track.id) {
        startIndex = index;
      } else {
        t.isPlaying = false;
        t.isPaused = false;
      }
    });
    this.playlist.index = startIndex;
    await setCurrentPlaylist(this.playlist);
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
  _handleTouchStart = (e: any) => {
    this.touchstartX = e.changedTouches[0].screenX;
    this.touchstartY = e.changedTouches[0].screenY;
  };
  private _getTouchMovement(e: any) {
    const x = e.changedTouches[0].screenX;
    const y = e.changedTouches[0].screenY;
    return {
      x,
      y,
      ratio: {
        x: Math.abs(x - this.touchstartX) / Math.abs(y - this.touchstartY),
        y: Math.abs(y - this.touchstartY) / Math.abs(x - this.touchstartX),
      },
    };
  }
  _handleTouchEnd = (e: any) => {
    const { x, y, ratio } = this._getTouchMovement(e);

    if (ratio.y > 6) {
      // swipe up or down
      e.stopImmediatePropagation();
      y > this.touchstartY
        ? (this.isBottomShown = false)
        : (this.isBottomShown = true);
    } else if (ratio.x > 3) {
      // swipe left or right
      e.stopImmediatePropagation();
      x > this.touchstartX ? this._previous() : this._next();
    }
    return true;
  };
  _handleTouchEndControls = (e: any) => {
    const { y, ratio } = this._getTouchMovement(e);

    if (ratio.y > 6) {
      // swipe up or down
      e.stopImmediatePropagation();
      y > this.touchstartY
        ? (this.isBottomShown = false)
        : (this.isBottomShown = true);
    }
    return true;
  };
  _openModal() {
    this.shadowRoot?.querySelector('dialog')?.showModal();
  }
  _closeModal() {
    this.shadowRoot?.querySelector('dialog')?.close();
  }
  async updated() {
    const albumArtElements = this.shadowRoot?.querySelectorAll('album-art');
    albumArtElements?.forEach(albumArt => {
      // @ts-ignore
      if (albumArt.offsetWidth && albumArt.dimension !== albumArt.offsetWidth) {
        // @ts-ignore
        albumArt.setAttribute('dimension', albumArt.offsetWidth);
      }
    });
  }
  render() {
    return renderNowPlaying({
      track: this.track,
      previousTrack: this.track ? this._getPreviousTrack() : null,
      nextTrack: this.track ? this._getNextTrack() : null,
      hasCanvas: this.hasCanvas,
      smallArt: this.smallArt,
      classicVis: this.classicVis,
      isBottomShown: this.isBottomShown,
      hasError: this.hasError,
      playlist: this.playlist,
      isShuffled: this.isShuffled,
      onTouchStart: event => this._handleTouchStart(event),
      onTouchEnd: event => this._handleTouchEnd(event),
      onTouchEndControls: event => this._handleTouchEndControls(event),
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
