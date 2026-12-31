import { toAddress } from '../../utils/base-path';
import { html, nothing, PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import popoverMenu from '../../styles/popover-menu';
import tag from '../../styles/tag';
import trackNav from '../../styles/track-nav';
import { playerContext, pluginContext } from '../../services/contexts';
import { artistPath, trackAlbumPath } from '../../services/navigation-service';
import type { PlayerTrackUpdate } from '../../services/player-service';
import { ServiceConsumer } from '../../services/service-consumer';
import { pauseIcon } from '../icons/pause';
import { playIcon } from '../icons/play';
import { viewMoreIcon } from '../icons/view-more';
import { PopoverMenu } from '../main-menu/popover-menu';
import { ToastEvent } from '../toast/toast-event';
import { OpenTrackInfoEvent } from './track-info-event';
import type { PluginTrackAction } from './plugin-track-actions';
import type { Track } from '../musicdb';
import { hasCollectionAlbum, isLocalTrack } from '../musicdb/local';
import '../drop/dropped-label';
import { formatClock } from '../../utils/time';
import { formatFileType } from '../../utils/file-type';
import { hasMoreDiscs } from './disc-view';
import { getSettingByName } from '../../utils/settings';
import { canCalculateTrack } from '../../utils/replaygain/eligible';
import { uploadService } from '../../services/upload-service';
import { refreshUploadCapabilities } from '../../utils/drop/upload-capabilities';

@customElement('track-in-list')
export class TrackInList extends PopoverMenu {
  @property()
  track: Track | null = null;
  @property({ type: String })
  type = 'album';
  @property({ type: String })
  context = '';
  @property({ type: Boolean })
  showAlbum = false;
  @property({ type: Boolean, reflect: true })
  isActive = false;
  @property({ type: Boolean })
  showDisc = true;
  /** Whether the row shows the track number; by default only in an album. */
  @property({ type: Boolean })
  numbered: boolean | undefined;
  @property({ type: Number })
  playcount: number | undefined;
  /** In a listbox, which moves the focus itself: the menu button is not a tab stop. */
  @property({ type: Boolean, attribute: 'in-listbox' })
  inListbox = false;
  /** Whether the track is loved on Last.fm, looked up when its menu opens;
   *  undefined until then, and without Last.fm. */
  @state()
  private loved: boolean | undefined;
  /** Whether the menu offers to calculate ReplayGain, looked up when it opens. */
  @state()
  private replayGain = false;
  /** What plugins offer for the track, looked up when the menu opens. */
  @state()
  private pluginActions: PluginTrackAction[] = [];
  private asking?: AbortController;

  static styles = [trackNav, tag, popoverMenu];
  private readonly plugins = new ServiceConsumer(this, pluginContext);
  protected readonly playback = new ServiceConsumer(
    this,
    playerContext,
    (playback, signal) => {
      playback.on('track-update', this._updatePlayer, { signal });
      // the same track object, with other details
      playback.on(
        'details-change',
        () => {
          this.requestUpdate();
          this.shadowRoot?.querySelector('dropped-label')?.requestUpdate();
        },
        { signal },
      );
    },
  );
  _updatePlayer = ({ track }: PlayerTrackUpdate) => {
    this._update(track);
  };
  _update(track: Track) {
    if (track?.id === this.track?.id) {
      this.track = { ...track };
      return;
    }
    if (
      this.track &&
      (this.isActive || this.track.isPlaying || this.track.isPaused)
    ) {
      this.track.isPlaying = false;
      this.track.isPaused = false;
      this.isActive = false;
      this.requestUpdate();
    }
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.isActive = false;
  }
  protected willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('track') && changed.get('track')?.id !== this.track?.id) {
      this.loved = undefined;
      this.pluginActions = [];
    }
    if (changed.has('track')) {
      this.isActive = !!(this.track?.isPlaying || this.track?.isPaused);
    }
  }

  /** The file type, in a list of tracks from many albums. */
  private get _fileType() {
    return this.type === 'album' ? undefined : formatFileType(this.track?.type);
  }
  /** The duration; under it the time played, in the playing row, or the
   *  file type, which a skin can also have in a column (_renderType). */
  private _renderTime() {
    const track = this.track;
    const below = this.isActive
      ? formatClock(track?.position ?? 0, track?.duration)
      : this._fileType;
    return html`<span class="time">
      <span>${formatClock(track?.duration ?? 0)}</span>
      ${
        below
          ? html`<span class="time-below ${this.isActive ? '' : 'file-type'}"
              >${below}</span
            >`
          : nothing
      }
    </span>`;
  }
  /** Shows only in columns, also when empty: it keeps them in line. */
  private _renderType() {
    return this._fileType === undefined
      ? nothing
      : html`<span class="type">${this._fileType}</span>`;
  }
  private get _showsDisc() {
    return (
      this.showDisc && this.context !== 'album' && hasMoreDiscs(this.track)
    );
  }
  /** Playing or paused, as an icon with its word for assistive technology. */
  private _renderState(noNumber = false) {
    const playing = this.track?.isPlaying;
    return html`<span class="state ${noNumber ? 'no-number' : ''}"
      >${playing ? playIcon : pauseIcon}<span class="sr-only"
        >${playing ? 'Playing' : 'Paused'}</span
      ></span
    >`;
  }
  private _renderNumber() {
    if (this.isActive) return this._renderState();
    return this._showsDisc
      ? html`${this.track?.disc} &bull; ${this.track?.number}`
      : this.track?.number;
  }
  /** The artist, the album where the list shows it, and tags. In columns an
   *  empty one keeps its place; below the title it takes no room. */
  private _renderSubtitle() {
    const artist = this.track?.credit;
    const album = this.showAlbum ? this.track?.album?.name : undefined;
    const played = this.playcount !== undefined;
    const dropped = isLocalTrack(this.track);
    const empty = !artist && !album && !played && !dropped;
    return html`<span class="subtitle ${empty ? 'empty' : ''}"
      ><span class="artist">${artist}</span>${
        artist && album ? html`<span class="separator"> • </span>` : nothing
      }${this.showAlbum ? html`<span class="album">${album}</span>` : nothing}${
        played || dropped
          ? html`<span class="tags"
              >${
                played
                  ? html` <span class="tag"
                      >${`Played ${this.playcount} ${this.playcount === 1 ? 'time' : 'times'}`}</span
                    >`
                  : nothing
              }${
                dropped
                  ? html` <dropped-label
                      .track=${this.track}
                      ?in-listbox=${this.inListbox}
                    ></dropped-label>`
                  : nothing
              }</span
            >`
          : nothing
      }</span
    >`;
  }
  private _showInfo() {
    this._close();
    if (this.track) this.dispatchEvent(new OpenTrackInfoEvent(this.track));
  }
  /** Opening the menu looks up whether the track is loved. */
  private _menuToggle = (e: ToggleEvent) => {
    this._onToggle(e);
    const track = this.track;
    if (e.newState !== 'open' || !track) return;
    void import('./track-actions')
      .then(actions => actions.lovedState(track))
      .then(loved => {
        if (this.track?.id === track.id) this.loved = loved;
      });
    void this._lookUpReplayGain(track);
    void this._lookUpPluginActions(track);
  };
  private async _lookUpPluginActions(track: Track) {
    this.asking?.abort();
    const { signal } = (this.asking = new AbortController());
    const actions = this.plugins.value?.pageActions('trackActions') ?? [];
    if (!actions.length || !hasCollectionAlbum(track)) {
      this.pluginActions = [];
      return;
    }
    const { offered } = await import('./plugin-track-actions');
    await offered(actions, track, signal, found => {
      this.pluginActions = found;
    });
  }
  /** Offered while ReplayGain is on, for a track without a gain that the
   *  server can tag, and no upload runs. */
  private async _lookUpReplayGain(track: Track) {
    if (!(await getSettingByName('replaygain'))) {
      this.replayGain = false;
      return;
    }
    if (!uploadService.capabilities) await refreshUploadCapabilities();
    if (this.track?.id !== track.id) return;
    this.replayGain = !uploadService.progress && canCalculateTrack(track);
  }
  private async _calculateReplayGain() {
    const track = this.track;
    if (!track) return;
    this._close();
    const { calculateReplayGain } = await import('../replaygain/calculate');
    calculateReplayGain(this, { track });
  }
  private async _toggleLoved() {
    const track = this.track;
    if (!track || this.loved === undefined) return;
    this._close();
    const loved = !this.loved;
    this.loved = loved;
    try {
      const actions = await import('./track-actions');
      await actions.setLoved(track, loved, this.playback.value);
    } catch (error) {
      console.error('Unable to change the loved state:', error);
      if (this.track?.id === track.id) this.loved = !loved;
    }
  }
  /** Builds the radio, which takes a while: a toast says so, and then
   *  that it plays, or that it could not be made. */
  private _startArtistRadio() {
    const track = this.track;
    const name = track?.album?.artist?.name;
    if (!track || !name) return;
    this._close();
    const playback = this.playback.value;
    const pending = import('./track-actions')
      .then(actions => actions.startArtistRadio(track, playback))
      .then(() => `Playing artist radio for ${name}`);
    this.dispatchEvent(
      new ToastEvent(`Creating artist radio for ${name}…`, {
        pending,
        failure: `Could not create an artist radio for ${name}`,
      }),
    );
  }
  /**
   * The menu at the pointer: by the right mouse button, or by holding the row
   * on a touch screen. The Menu key and Shift+F10 open it at its button. With
   * Shift it is the browser's own menu.
   */
  private _contextMenu(e: MouseEvent) {
    const { menu } = this;
    if (e.shiftKey || !menu || e.composedPath().includes(menu)) return;
    e.preventDefault();
    e.stopPropagation();
    const isTouch = (e as PointerEvent).pointerType === 'touch';
    this.byPointer = isTouch || e.button === 2;
    if (!this.byPointer) {
      this._showMenu();
      return;
    }
    const row = e.currentTarget as HTMLElement;
    const { left, top } = row.getBoundingClientRect();
    row.style.setProperty('--at-x', `${e.clientX - left}px`);
    row.style.setProperty('--at-y', `${e.clientY - top}px`);
    // Letting go would close a menu that opened before it. On Windows this
    // event comes after that.
    if (!e.buttons && !isTouch) {
      this._showMenu(true);
      return;
    }
    const released = new AbortController();
    const { signal } = released;
    const open = (event: Event) => {
      released.abort();
      if (event.type === 'pointerup' || isTouch)
        setTimeout(() => this._showMenu(true));
    };
    window.addEventListener('pointerup', open, { signal, capture: true });
    window.addEventListener('pointercancel', open, { signal, capture: true });
  }
  private _showMenu(atPointer = false) {
    const { menu } = this;
    if (!menu || !this.isConnected) return;
    menu.classList.toggle('at-pointer', atPointer);
    if (!menu.matches(':popover-open')) menu.showPopover?.();
  }
  /** Up and down go along the rows of the page, as in a list of the system. */
  private _rowKeydown(e: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const rows = [
      ...(this.getRootNode() as ParentNode).querySelectorAll<TrackInList>(
        'track-in-list',
      ),
    ];
    const next = rows[rows.indexOf(this) + step];
    if (!next) return;
    e.preventDefault();
    next.focusRow();
  }
  /** Gives the row the focus, clear of the bars over the page. */
  focusRow() {
    const row = this.shadowRoot?.querySelector<HTMLElement>('.activate');
    row?.focus({ preventScroll: true });
    this.scrollIntoView({ block: 'nearest' });
  }
  /** A link in the menu navigates; the menu closes behind it. */
  private _followLink() {
    this.menu?.hidePopover?.();
  }
  /**
   * The menu, in sections as a GtkPopoverMenu: what to play and Last.fm,
   * where to go, and the properties. Going to the album is left out where
   * the list is that album.
   */
  private _renderMenu() {
    const track = this.track;
    // a dropped track that is not in the collection has no pages to go to
    const artist = hasCollectionAlbum(track) ? track?.album?.artist : undefined;
    const item = (label: string, action: () => void) =>
      html`<button role="menuitem" tabindex="-1" @click=${action}>
        ${label}
      </button>`;
    const link = (label: string, href: string) =>
      html`<a
        role="menuitem"
        tabindex="-1"
        href=${toAddress(href)}
        @click=${this._followLink}
        >${label}</a
      >`;
    return html`
      ${artist ? item('Start artist radio', () => this._startArtistRadio()) : nothing}
      ${
        this.loved === undefined
          ? nothing
          : item(this.loved ? 'Unlove track' : 'Love track', () =>
              this._toggleLoved(),
            )
      }
      ${
        artist
          ? html`<div role="separator"></div>
              ${
                this.type !== 'album'
                  ? link('Go to album', trackAlbumPath({ ...track, artist }))
                  : nothing
              }
              ${link('Go to artist', artistPath(artist))}
              <div role="separator"></div>`
          : nothing
      }
      ${
        this.pluginActions.length
          ? html`${this.pluginActions.map(({ title, run }) =>
                item(title, () => {
                  this._close();
                  void run(this);
                }),
              )}
              <div role="separator"></div>`
          : nothing
      }
      ${
        this.replayGain
          ? item('Calculate ReplayGain', () => void this._calculateReplayGain())
          : nothing
      }
      ${item('Properties', () => this._showInfo())}
    `;
  }
  /** The menu lives in the row: its clicks do not play the track, and its
   *  keys do not move a listbox around it or run the app's shortcuts. */
  private _contain(e: Event) {
    e.stopPropagation();
  }
  private _menuKeydown(e: KeyboardEvent) {
    this._onKeydown(e);
    e.stopPropagation();
  }
  /**
   * An activatable AdwActionRow: the number (or the playing state), the
   * title over a dimmed subtitle, the time, and a menu button at the end,
   * all centred in the row's height. Outside a listbox the title is a
   * button that stretches over the whole row, so the row takes the focus
   * and plays with Enter or Space, as a click on it does; in a listbox
   * the list does that itself.
   */
  render() {
    const numbered = this.numbered ?? this.type === 'album';
    const title = this.track?.title;
    return html`
      <div
        class="track ${this.isActive ? 'active' : ''} ${
          this.inListbox ? 'in-listbox' : ''
        }"
        @contextmenu=${this._contextMenu}
      >
        ${
          numbered
            ? html`<span class="num ${this._showsDisc ? 'with-disc' : ''}"
                >${this._renderNumber()}</span
              >`
            : nothing
        }
        <span class="text">
          <span class="title"
            >${this.isActive ? this._renderState(numbered) : nothing}${
              this.inListbox
                ? html`<span class="label">${title}</span>`
                : html`<button
                    type="button"
                    class="label activate"
                    @keydown=${this._rowKeydown}
                  >
                    ${title}
                  </button>`
            }</span
          >
          ${this._renderSubtitle()}
        </span>
        ${this._renderType()} ${this._renderTime()}
        <button
          type="button"
          class="menu-button"
          popovertarget="track-menu"
          aria-haspopup="menu"
          aria-label="Track menu"
          title="Track menu"
          tabindex=${this.inListbox ? -1 : nothing}
          @pointerdown=${() => {
            this.byPointer = true;
            this.menu?.classList.remove('at-pointer');
          }}
          @keydown=${(e: KeyboardEvent) => {
            this.byPointer = false;
            this.menu?.classList.remove('at-pointer');
            this._contain(e);
          }}
          @click=${this._contain}
        >
          ${viewMoreIcon}
        </button>
        <span class="at"></span>
        <div
          id="track-menu"
          popover
          role="menu"
          tabindex="-1"
          aria-label="Track menu"
          @toggle=${this._menuToggle}
          @keydown=${this._menuKeydown}
          @click=${this._contain}
        >
          ${this._renderMenu()}
        </div>
      </div>
    `;
  }
}
