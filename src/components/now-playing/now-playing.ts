import dropped from '../../styles/dropped';
import { SettingWatch } from '../../services/setting-watch';
import { LitElement, type PropertyValues } from 'lit';
import {
  customElement,
  property,
  query,
  queryAll,
  state,
} from 'lit/decorators.js';
import buttons from '../../styles/buttons';
import container from '../../styles/container';
import controls from '../../styles/controls';
import frostedGlass from '../../styles/frosted-glass';
import nowPlaying from '../../styles/now-playing';
import progress from '../../styles/progress-bar';
import seekbar from '../../styles/seekbar';
import pausedArt from '../../styles/paused-art';
import smallMuted from '../../styles/small-muted';
import trackList from '../../styles/track-list';
import undershoot from '../../styles/undershoot';
import motion from '../../styles/motion';
import {
  followContext,
  playerContext,
  pluginContext,
  receiverContext,
  targetsContext,
} from '../../services/contexts';
import type { PlayerTrackUpdate } from '../../services/player-service';
import type { PluginService } from '../../services/plugin-service';
import { ServiceConsumer } from '../../services/service-consumer';
import type { SlideDirection } from '../../utils/animations';
import { followScroll } from '../../utils/follow-scroll';
import { setSetting } from '../../utils/settings';
import { TrackChange } from '../../utils/track-change';
import {
  PAUSE_PLAYER,
  PLAY_PLAYER_START,
  getCurrentPlaylist,
  setCurrentPlaylist,
  type Playlist,
} from '../../utils/player';
import { isFling, SwipeRecognizer, type SwipeEnd } from '../../utils/swipe';
import type { AlbumArt } from '../album-art/album-art';
import { showModalDialog, takeBack } from '../../utils/open-layers';
import { startViewTransition } from '../../utils/view-transitions';
import { renderNowPlaying } from './now-playing-view';
import type { Track } from '../musicdb';
import type { AudioTap } from '../../utils/audio-tap';

/** Room for the playlist as a panel over the page: see styles/now-playing.ts. */
const WIDE = window.matchMedia('(min-width: 1000px)');

@customElement('now-playing')
export class NowPlaying extends LitElement {
  private readonly change = new TrackChange();
  private direction: SlideDirection = 'up';
  /** Whether the track came from elsewhere, not from beside the last one. */
  private artFades = false;
  @queryAll('.previous-album-art')
  private previousArtElements!: NodeListOf<HTMLElement>;
  @queryAll('.current-album-art')
  private currentArtElements!: NodeListOf<HTMLElement>;
  @queryAll('.next-album-art')
  private nextArtElements!: NodeListOf<HTMLElement>;
  @query('dialog')
  private dialog!: HTMLDialogElement | null;
  @property()
  route = '';
  @property({ type: Boolean })
  hasError = false;
  @state()
  track: Track | null = null;
  @state()
  isShuffled = false;
  @state()
  hasCanvas = false;
  @state()
  smallArt = false;
  @state()
  visualizer = '';
  @state()
  private canVisualize = true;
  @state()
  private audioSource: AudioTap | undefined;
  /** The playlist is a panel at the end of the page, not a sheet. */
  @state()
  private wide = WIDE.matches;
  /** The pane is open, which is remembered; the sheet always starts closed. */
  @state()
  private paneOpen = false;
  @state()
  private sheetOpen = false;
  /** Back closes the sheet; the pane beside the art stays, as it is no step. */
  private readonly sheetLayer = {
    isOpen: () => this.isConnected && !this.wide && this.sheetOpen,
    back: () => this._togglePlaylist(),
  };
  /** The track the open list was last scrolled to. */
  private followed: string | undefined;
  @query('.playlist-pane')
  private playlistPane!: HTMLElement | null;
  @query('.playlist')
  private playlistScroller!: HTMLElement | null;
  @query('.sheet-handle')
  private sheetHandle!: HTMLElement | null;
  @query('.playlist-handle')
  playlistHandle: HTMLElement | undefined;
  @query('.playlist-button')
  private playlistButton!: HTMLElement | null;
  /** How far the sheet is up while a finger drags it, from 0 to 1. */
  @state()
  private playlistProgress: number | undefined;
  @state()
  private artOffset: number | undefined;
  private playlistFrom = 0;
  private artWidth = 0;
  /** Tracks skipped before the player caught up: its news of them is old. */
  private readonly leftTracks = new Set<string>();
  private leftTrackTimer: number | undefined;
  @state()
  playlist: Playlist | null = null;
  /** The device on the network the music plays on, by name. */
  @state()
  private playingOn: string | undefined;
  /** That device is a DAC player: its position is precise enough to play along. */
  @state()
  private playsAlong = false;
  protected readonly targets = new ServiceConsumer(
    this,
    targetsContext,
    (targets, signal) => {
      const update = () => {
        this.playingOn = targets.selected?.name;
        this.playsAlong = !!targets.selected?.output;
      };
      targets.on('selected-change', update, { signal });
      update();
    },
  );
  /** The device that plays on this one; undefined while none does. */
  @state()
  private controlledBy: string | undefined;
  private readonly receiver = new ServiceConsumer(
    this,
    receiverContext,
    (receiver, signal) => {
      this.controlledBy = receiver.controlledBy;
      receiver.on(
        'controlled-change',
        ({ controlledBy }) => (this.controlledBy = controlledBy),
        { signal },
      );
    },
  );
  /** The device this one follows, by name. */
  @state()
  private followingName: string | undefined;
  private readonly follow = new ServiceConsumer(
    this,
    followContext,
    (follow, signal) => {
      const update = () => (this.followingName = follow.followed?.name);
      follow.on('followed-change', update, { signal });
      update();
    },
  );
  private readonly playback = new ServiceConsumer(
    this,
    playerContext,
    (playback, signal) => {
      this.track = playback.currentTrack ?? this.track;
      this.isShuffled = playback.isShuffled;
      this.hasError = playback.hasError;
      this.audioSource = playback.audioSource;
      playback.on(
        'audio-source-change',
        ({ source }) => (this.audioSource = source),
        { signal },
      );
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
      playback.on('playlist-extended', () => void this._updatePlaylist(), {
        signal,
      });
    },
  );
  protected readonly plugins = new ServiceConsumer(
    this,
    pluginContext,
    (plugins, signal) => {
      this._syncVisualizers(plugins);
      plugins.on('change', () => this._syncVisualizers(plugins), { signal });
    },
  );
  protected readonly visualSetting = new SettingWatch(
    this,
    'visual',
    visual => (this.hasCanvas = !!visual),
  );
  protected readonly visualizerSetting = new SettingWatch(
    this,
    'visualizer',
    visualizer => (this.visualizer = visualizer),
  );
  protected readonly smallArtSetting = new SettingWatch(
    this,
    'smallArt',
    smallArt => (this.smallArt = !!smallArt),
  );
  protected readonly paneSetting = new SettingWatch(
    this,
    'playlistPane',
    open => (this.paneOpen = !!open),
  );

  static styles = [
    container,
    progress,
    seekbar,
    buttons,
    controls,
    frostedGlass,
    trackList,
    undershoot,
    motion,
    nowPlaying,
    pausedArt,
    smallMuted,
    dropped,
  ];
  constructor() {
    super();
    this._updatePlaylist();
  }
  connectedCallback() {
    super.connectedCallback();
    WIDE.addEventListener('change', this._onWidth);
    this._onWidth();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    WIDE.removeEventListener('change', this._onWidth);
    this._resetArt();
    this._clearLeftTracks();
    this.playback.value?.setVisualizing(false);
  }
  protected willUpdate() {
    this.change.show(this.track, this.direction);
    this.playback.value?.setVisualizing(this.isConnected && this.hasVisualizer);
    if (!this.hasVisualizer) return;
    import('../plugins/plugin-visualizer').catch(error => {
      console.error('Unable to load the visualisation:', error);
    });
  }
  private _syncVisualizers(plugins: PluginService) {
    // until the plugins are known, the page is as it is with a visualizer
    this.canVisualize =
      !plugins.listed || plugins.nowPlayingVisualizers().length > 0;
  }
  /** Whether there is a visualizer to show, and it is on. */
  private get visualizes() {
    return this.hasCanvas && this.canVisualize;
  }
  /** Small art has a glass panel, which the player grows into. */
  get hasPanel() {
    return this.smallArt && this.visualizes;
  }
  private get hasVisualizer() {
    // a device on the network plays it: no audio here to show, unless it
    // plays along (shadow-audio.ts)
    const heard = !this.playingOn || this.playsAlong;
    return this.visualizes && heard && !this.followingName;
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
    if (track && this.leftTracks.has(track.id)) return;
    this._clearLeftTracks();
    if (track?.id !== this.track?.id) this._changeTrack(track);
    else this.track = track;
    if (type === PLAY_PLAYER_START || type === PAUSE_PLAYER) {
      await this._updatePlaylist();
    }
    this.requestUpdate();
  }
  _resetTrack(track: Track) {
    const tmp = track;
    tmp.isPlaying = false;
    tmp.isPaused = false;
    return tmp;
  }
  _previous() {
    this._skipTo(this._getNeighbour(-1));
    this.playback.value?.previous();
  }
  _togglePlayPause() {
    this.playback.value?.togglePlayPause();
  }
  _next() {
    this._skipTo(this._getNeighbour(1));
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
  /** Whether the playlist shows, as a pane or as a sheet. */
  private get isPlaylistShown() {
    return this.wide ? this.paneOpen : this.sheetOpen;
  }
  _togglePlaylist() {
    if (!this.wide) {
      this.sheetOpen = !this.sheetOpen;
      return;
    }
    this.paneOpen = !this.paneOpen;
    void setSetting('playlistPane', this.paneOpen);
  }
  private _onPlaylistKeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !this.isPlaylistShown) return;
    event.preventDefault();
    this._togglePlaylist();
  }
  /** Which of the two the styles show: the same query as theirs. */
  private readonly _onWidth = () => {
    this.wide = WIDE.matches;
    this.sheetOpen = false;
    this.playlistProgress = undefined;
  };

  /** How far the sheet slides: its own height. */
  private get playlistTravel() {
    return Math.max(this.playlistPane?.offsetHeight ?? 0, 1);
  }
  private _startPlaylistDrag(event: Event) {
    if (this.wide) return false;
    // where a skin shows the handle, that is what pulls the sheet up
    const handle = this.playlistHandle;
    if (
      !this.sheetOpen &&
      handle?.getClientRects().length &&
      !event.composedPath().includes(handle)
    )
      return false;
    this.playlistFrom = this.sheetOpen ? 1 : 0;
    // it comes up where the music is
    if (!this.sheetOpen) this._showPlayingTrack();
    return true;
  }
  private _movePlaylist(dy: number) {
    const progress = this.playlistFrom - dy / this.playlistTravel;
    this.playlistProgress = Math.min(1, Math.max(0, progress));
  }
  private _endPlaylistDrag({ vy }: SwipeEnd) {
    const progress = this.playlistProgress ?? this.playlistFrom;
    this.playlistProgress = undefined;
    this.sheetOpen = Math.abs(vy) >= 0.3 ? vy < 0 : progress >= 0.5;
  }
  /** Scrolls the playing track to the middle of the list. */
  private _showPlayingTrack(behavior: ScrollBehavior = 'auto') {
    const { playlist, track, playlistScroller: scroller } = this;
    if (!playlist || !track || !scroller) return;
    const at = playlist.index ?? 0;
    const index =
      playlist.tracks[at]?.id === track.id
        ? at
        : playlist.tracks.findIndex(({ id }) => id === track.id);
    const row = scroller.querySelectorAll<HTMLElement>('track-in-list')[index];
    if (!row) return;
    // not scrollIntoView(): that would move the page around the list too; and
    // by offsets, as the panel may still be growing
    const top = row.offsetTop - scroller.offsetTop;
    scroller.scrollTo({
      top: top - (scroller.clientHeight - row.offsetHeight) / 2,
      behavior,
    });
  }
  protected updated(changed: PropertyValues) {
    const id = this.track?.id;
    if (!this.isPlaylistShown) {
      this.followed = undefined;
    } else if (this.playlist && id !== this.followed) {
      // there at once as it opens, and gliding along with the music after
      const behavior =
        this.followed === undefined ? 'auto' : followScroll(this);
      this.followed = id;
      // the rows draw themselves first
      requestAnimationFrame(() => this._showPlayingTrack(behavior));
    }
    // closed from within: the focus goes back to its button
    if (changed.get('paneOpen') && this.playlistPane?.matches(':focus-within'))
      this.playlistButton?.focus({ preventScroll: true });
    // the page behind the sheet is inert: the focus goes along
    if (changed.has('sheetOpen') && !this.wide) {
      if (this.sheetOpen) takeBack(this.sheetLayer);
      if (this.sheetOpen) this.sheetHandle?.focus({ preventScroll: true });
      else if (changed.get('sheetOpen'))
        this.playlistButton?.focus({ preventScroll: true });
    }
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
    return (this._artElement(direction)?.getClientRects().length ?? 0) > 0;
  }
  private _moveArt(dx: number) {
    const direction = dx > 0 ? 'previous' : 'next';
    this.artOffset = this._canSlide(direction) ? dx : dx / 4;
  }
  private _endArtDrag(end: SwipeEnd) {
    const direction = end.dx > 0 ? 'previous' : 'next';
    const flung = isFling(end, 'x', this.artWidth / 3);
    // the art goes on from where it was let go, in CSS: to its place, or back
    this._resetArt();
    if (flung) direction === 'previous' ? this._previous() : this._next();
  }
  /**
   * Shows another track. One next to the current one slides in, as its art
   * takes the place of the current art (see the styles); any other fades in.
   */
  private _changeTrack(track: Track) {
    const previous = this._getNeighbour(-1)?.id;
    const next = this._getNeighbour(1)?.id;
    this.direction = track.id === previous && track.id !== next ? 'down' : 'up';
    // a track that is in the strip twice can't be told apart there
    this.artFades =
      previous === next || (track.id !== previous && track.id !== next);
    this._resetArt();
    this.track = track;
  }
  /** Shows the track skipped to at once, ahead of the player. */
  private _skipTo(target: Track | undefined) {
    if (!target || !this.track || target.id === this.track.id) return;
    this.leftTracks.add(this.track.id);
    this.leftTracks.delete(target.id);
    window.clearTimeout(this.leftTrackTimer);
    this.leftTrackTimer = window.setTimeout(
      () => this._clearLeftTracks(),
      10_000,
    );
    this._changeTrack(target);
  }
  private _resetArt() {
    this.artOffset = undefined;
  }
  private _clearLeftTracks() {
    window.clearTimeout(this.leftTrackTimer);
    this.leftTrackTimer = undefined;
    this.leftTracks.clear();
  }

  private readonly artSwipe = new SwipeRecognizer({
    accept: ({ axis }, event) => {
      if (axis === 'y') return this._startPlaylistDrag(event);
      this.artWidth = this._artElement('current')?.offsetWidth ?? 0;
      return true;
    },
    move: ({ axis, dx, dy }) => {
      if (axis === 'y') this._movePlaylist(dy);
      else this._moveArt(dx);
    },
    end: end => {
      if (end.axis === 'y') this._endPlaylistDrag(end);
      else this._endArtDrag(end);
    },
    cancel: () => {
      this.playlistProgress = undefined;
      this._resetArt();
    },
  });
  private readonly controlsSwipe = new SwipeRecognizer({
    accept: ({ axis }, event) => axis === 'y' && this._startPlaylistDrag(event),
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
    startViewTransition(() => showModalDialog(dialog));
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
  render() {
    return renderNowPlaying({
      change: this.change,
      artFades: this.artFades,
      track: this.track,
      previousTrack: this._getNeighbour(-1),
      nextTrack: this._getNeighbour(1),
      playlistProgress: this.playlistProgress,
      artOffset: this.artOffset,
      hasVisualizer: this.hasVisualizer,
      // it makes room for a visualizer, and stays small on another device: the
      // page does not change with where the music plays
      smallArt: this.hasPanel,
      visualizer: this.visualizer,
      audioSource: this.audioSource,
      isPlaylistShown: this.isPlaylistShown,
      isSheetOpen: !this.wide && this.sheetOpen,
      hasError: this.hasError,
      playlist: this.playlist,
      isShuffled: this.isShuffled,
      playingOn: this.followingName ? undefined : this.playingOn,
      controlledBy: this.controlledBy,
      onTakeOver: () => this.receiver.value?.takeOver(),
      followingName: this.followingName,
      onStopFollowing: () => this.follow.value?.stop(),
      artSwipe: this.artSwipe,
      controlsSwipe: this.controlsSwipe,
      onSeek: seconds => this.playback.value?.setPosition(seconds),
      onOpenModal: () => this._openModal(),
      onCloseModal: () => this._closeModal(),
      onCancelModal: event => this._cancelModal(event),
      // the size of the large art, 90vmin: it loads at that size at once
      modalDimension: Math.round(
        Math.min(window.innerHeight, window.innerWidth) * 0.9,
      ),
      onPrevious: () => this._previous(),
      onTogglePlayPause: () => this._togglePlayPause(),
      onNext: () => this._next(),
      onTogglePlaylist: () => this._togglePlaylist(),
      onPlaylistKeydown: event => this._onPlaylistKeydown(event),
      onToggleLoved: () => this._toggleLoved(),
      onToggleShuffle: () => this._toggleShuffle(),
      onSetPlaylist: track => this._setPlaylist(track),
    });
  }
}
