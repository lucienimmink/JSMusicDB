import '@lit-labs/virtualizer';
import type { LitVirtualizer } from '@lit-labs/virtualizer';
import { Task } from '@lit/task';
import { LitElement, html, nothing, type PropertyValues } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { styleMap } from 'lit/directives/style-map.js';
import browse from '../../styles/browse';
import buttons from '../../styles/buttons';
import forms from '../../styles/forms';
import frostedGlass from '../../styles/frosted-glass';
import smallMuted from '../../styles/small-muted';
import {
  libraryContext,
  navigationContext,
  playerContext,
  settingsContext,
} from '../../services/contexts';
import type { PlayerTrackUpdate } from '../../services/player-service';
import type { SettingChange } from '../../services/settings-service';
import { ServiceConsumer } from '../../services/service-consumer';
import {
  browseUrl,
  buildBrowseIndex,
  type BrowseArtist,
} from '../../utils/browse-index';
import {
  ListboxKeys,
  firstOption,
  type ListboxModel,
} from '../../utils/listbox';
import { pinAccentArt } from '../../utils/colour';
import { playAlbum, sortAlbumTracks } from '../../utils/player';
import { formatDuration } from '../../utils/time';
import { followScroll } from '../../utils/follow-scroll';
import {
  DEFAULT_SETTINGS,
  getSettingByName,
  setSetting,
} from '../../utils/settings';
import musicdb from '../musicdb';
import '../album-art/album-art';
import '../app-link/app-link';
import '../track/track';
import '../jump-list/jump-list';
import { searchIcon } from '../icons/search';
import type { JumpEvent, JumpList } from '../jump-list/jump-list';
import '../album/album-art-overlay';
import type { AlbumArtOverlay } from '../album/album-art-overlay';
import './browse-playlist';
import type { BrowsePlaylist, PlayingAlbumEvent } from './browse-playlist';
import type { AlbumArt } from '../album-art/album-art';
import type { Album, Track } from '../musicdb';
import { toPluginAlbum, toPluginArtist } from '../../plugins/convert';
import type { PluginAlbum, PluginArtist } from '../../plugins/api.js';
import '../plugins/plugin-page-actions';

/**
 * What plugins' buttons get, made once per artist or album: a new copy
 * would have the buttons ask the plugins again at every render.
 */
const artistSubjects = new WeakMap<BrowseArtist, PluginArtist | undefined>();
const albumSubjects = new WeakMap<Album, PluginAlbum>();
const artistSubject = (artist: BrowseArtist | undefined) => {
  if (!artist) return undefined;
  if (!artistSubjects.has(artist)) {
    const found = artist.albums.find(album => album.artist)?.artist;
    artistSubjects.set(artist, found ? toPluginArtist(found) : undefined);
  }
  return artistSubjects.get(artist);
};
const albumSubject = (album: Album | undefined) => {
  if (!album) return undefined;
  let subject = albumSubjects.get(album);
  if (!subject) albumSubjects.set(album, (subject = toPluginAlbum(album)));
  return subject;
};

type Column = 'artists' | 'albums' | 'tracks';
const COLUMNS: Column[] = ['artists', 'albums', 'tracks'];
/** The columns with a filter above their list. */
type FilterColumn = Exclude<Column, 'tracks'>;

interface LetterHeading {
  header: string;
  count: number;
}
interface DiscHeading {
  kind: 'disc';
  disc: number;
}
/** A selection on its way from the router: the artist or album key. */
interface Awaited {
  property: 'artist' | 'album';
  value: string;
}
type ArtistItem = BrowseArtist | LetterHeading;
type TrackItem = Track | DiscHeading;

const isLetter = (item: ArtistItem): item is LetterHeading => 'header' in item;
const isDisc = (item: TrackItem): item is DiscHeading => 'kind' in item;
const year = (album: Album) => Number(album.year) || 0;
/** The panes' height, in percent of the viewport. */
const SPLIT = { min: 15, max: 75, step: 2 } as const;
const clampSplit = (split: number) =>
  Math.round(Math.min(SPLIT.max, Math.max(SPLIT.min, split)));

/** Artists with a heading before each letter, for the jump list. */
const withLetters = (artists: BrowseArtist[]) => {
  const items: ArtistItem[] = [];
  let heading: LetterHeading | undefined;
  for (const artist of artists) {
    if (heading?.header !== artist.letter) {
      heading = { header: artist.letter, count: 0 };
      items.push(heading);
    }
    heading.count++;
    items.push(artist);
  }
  return items;
};

/** Text to match a filter against: lower case, without accents. */
const fold = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();

/** Whether a name contains the filter, ignoring case and accents. */
const matches = (name: string, filter: string) =>
  !filter || fold(name).includes(fold(filter));

/** Album tracks in play order, with a heading before each disc. */
const withDiscs = (album: Album | undefined): TrackItem[] => {
  if (!album) return [];
  const tracks = sortAlbumTracks(album.tracks);
  if (Object.keys(album.discs ?? {}).length < 2) return tracks;
  const items: TrackItem[] = [];
  let disc: number | undefined;
  for (const track of tracks) {
    if (track.disc !== disc) {
      disc = track.disc;
      items.push({ kind: 'disc', disc });
    }
    items.push(track);
  }
  return items;
};

/**
 * The column browser: artists, their albums and the album's tracks side by
 * side, with the current playlist below. The selection lives in the URL
 * (`/browse/:artist/:album`), so the back button and links work. The
 * artists and albums columns each have a filter above their list.
 */
@customElement('browse-view')
export class BrowseView extends LitElement {
  /** The selected artist's key, from the route. */
  @property()
  artist = '';
  /** The selected album's `escapedName`, from the route. */
  @property()
  album = '';
  /** The keyboard position in each column, as an item index. */
  @state()
  private active: Record<Column, number> = {
    artists: -1,
    albums: -1,
    tracks: -1,
  };
  /** What the artists and albums are filtered on, as typed. */
  @state()
  private filter: Record<FilterColumn, string> = { artists: '', albums: '' };
  @query('#artists')
  private artistList?: LitVirtualizer;
  /** The panes' height, in percent of the viewport; dragged and kept. */
  @state()
  private split: number = DEFAULT_SETTINGS.browseSplit;
  @query('jump-list')
  private jumplist?: JumpList;
  @query('.columns')
  private columns?: HTMLElement;
  @query('browse-playlist')
  private playlist?: BrowsePlaylist;
  private readonly keys = new ListboxKeys();
  /** Reveal the selection once the library has loaded. */
  private revealSelection = true;
  /**
   * The column to focus after the next render, or once the selection it
   * waits for has come back from the router.
   */
  private focusAfter?: { column: Column; waitFor?: Awaited };
  /** Whether to follow the playing track: select and show it. */
  private followTrack: boolean = DEFAULT_SETTINGS.followTrack;
  /** The playing track to show once its album is selected and rendered. */
  private pendingTrack?: {
    id: string;
    artist: string;
    album: string;
    /** a change of track animates; opening the page does not */
    smooth: boolean;
  };
  private followedId: string | undefined;

  static styles = [buttons, forms, smallMuted, frostedGlass, browse];

  private readonly index = new Task(this, {
    task: async () => {
      const mdb = await musicdb;
      const artists = buildBrowseIndex(Object.values(mdb.albums));
      return {
        artists,
        byKey: new Map(artists.map(artist => [artist.key, artist])),
      };
    },
    args: () => [],
  });
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this.index.run(), { signal });
    },
  );
  private readonly navigation = new ServiceConsumer(this, navigationContext);
  protected readonly playback = new ServiceConsumer(
    this,
    playerContext,
    (playback, signal) => {
      playback.on('track-change', update => void this._trackChanged(update), {
        signal,
      });
    },
  );
  protected readonly settingsService = new ServiceConsumer(
    this,
    settingsContext,
    (settings, signal) => {
      settings.on('change', this._settingChanged, { signal });
    },
  );

  get selectedArtist(): BrowseArtist | undefined {
    return this.index.value?.byKey.get(this.artist);
  }
  get selectedAlbum(): Album | undefined {
    return this.selectedArtist?.albums.find(
      ({ escapedName }) => escapedName === this.album,
    );
  }
  /** The artists that match the filter, with their letters. */
  private artistItems: ArtistItem[] = [];
  private letters: string[] = [];
  /** The selected artist's albums that match the filter. */
  private albums: Album[] = [];
  private trackItems: TrackItem[] = [];
  /** What artistItems was made from, so it is only made again on a change. */
  private artistsFrom?: { artists: BrowseArtist[]; filter: string };

  protected willUpdate(changed: PropertyValues<this>) {
    const artistChanged = changed.has('artist');
    // another artist has other albums: their filter starts afresh
    if (artistChanged && changed.get('artist') !== undefined) {
      this.filter = { ...this.filter, albums: '' };
    }
    if (artistChanged || changed.has('album')) this._clearHidingFilters();
    this._filterArtists();
    const artist = this.selectedArtist;
    this.albums = (artist?.albums ?? []).filter(album =>
      matches(album.name, this.filter.albums),
    );
    // compute once per selection: sorting is not free on big albums
    this.trackItems = withDiscs(this.selectedAlbum);
    if (
      artistChanged ||
      changed.has('album') ||
      (changed as Map<PropertyKey, unknown>).has('filter')
    ) {
      this._syncActive();
    }
  }

  /**
   * A new selection made elsewhere, by a link, Back or the playing track,
   * shows: a filter that would hide it is cleared. Typing a filter that
   * hides the current selection leaves both alone.
   */
  private _clearHidingFilters() {
    const artist = this.selectedArtist;
    const album = this.selectedAlbum;
    const { artists, albums } = this.filter;
    const hidesArtist = !!artist && !matches(artist.name, artists);
    const hidesAlbum = !!album && !matches(album.name, albums);
    if (!hidesArtist && !hidesAlbum) return;
    this.filter = {
      artists: hidesArtist ? '' : artists,
      albums: hidesAlbum ? '' : albums,
    };
  }

  private _filterArtists() {
    const artists = this.index.value?.artists ?? [];
    const filter = this.filter.artists;
    const from = this.artistsFrom;
    if (from?.artists === artists && from.filter === filter) return;
    this.artistsFrom = { artists, filter };
    const shown = artists.filter(({ name }) => matches(name, filter));
    this.artistItems = withLetters(shown);
    this.letters = [...new Set(shown.map(({ letter }) => letter))];
  }

  connectedCallback() {
    super.connectedCallback();
    void getSettingByName('browseSplit').then(split => {
      if (Number.isFinite(split)) this.split = clampSplit(split);
    });
    void getSettingByName('followTrack').then(followTrack => {
      this.followTrack = !!followTrack;
      if (this.followTrack)
        void this._follow(this.playback.value?.currentTrack);
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    // leaving the browser gives the accent back to the playing track
    pinAccentArt(null);
  }

  protected updated(changed: PropertyValues<this>) {
    if (changed.has('album') || changed.has('artist')) void this._pinAccent();
    if (!this.index.value) return;
    this._applyFocus(changed);
    this._revealPendingTrack(changed);
    this._revealAfterClearedFilter(changed);
    if (!this.revealSelection) return;
    this.revealSelection = false;
    this._syncActive();
    for (const column of COLUMNS) {
      if (this.active[column] >= 0) {
        this._reveal(column, this.active[column], 'center');
      }
    }
  }

  /** Puts the keyboard position on the selected artist and album. */
  private _syncActive() {
    const artistIndex = this.artistItems.findIndex(
      item => !isLetter(item) && item.key === this.artist,
    );
    const albumIndex = this.albums.findIndex(
      ({ escapedName }) => escapedName === this.album,
    );
    this.active = {
      artists: artistIndex,
      albums: albumIndex,
      tracks: -1,
    };
  }

  // Accent colour ----------------------------------------------------------

  /** The selected album's art, once it has loaded. */
  private get _selectedArt(): string | null {
    const art = this.renderRoot.querySelector<AlbumArt>(
      '#albums [aria-selected="true"] album-art',
    );
    if (!art || art.isDefault || !art.art || art.art.startsWith('data:')) {
      return null;
    }
    return art.art;
  }

  /** The selected album sets the accent colour while nothing plays. */
  private async _pinAccent() {
    if (!this.selectedAlbum) {
      pinAccentArt(null);
      return;
    }
    const art = this._selectedArt;
    // its art may still be loading: its art event pins it then
    if (!art || !(await getSettingByName('dynamicTheme'))) return;
    pinAccentArt(art);
  }

  // Selecting --------------------------------------------------------------

  private _go(path: string, replace: boolean) {
    this.navigation.value?.navigate(path, { replace });
  }

  /** Selecting an artist adds a history entry, so Back steps through them. */
  private _selectArtist(artist: BrowseArtist) {
    if (artist.key === this.artist) return;
    this._go(browseUrl(artist.key), false);
  }

  /** Selecting an album replaces the entry: Back goes to the last artist. */
  private _selectAlbum(album: Album) {
    if (album.escapedName === this.album) return;
    this._go(browseUrl(this.artist, album.escapedName), true);
  }

  /**
   * While an album plays, the browser selects it: when the page opens and
   * whenever the playing album changes. Browsing elsewhere in between is
   * left alone.
   */
  private _selectPlayingAlbum({ album }: PlayingAlbumEvent) {
    const artist = album.artist?.escapedName;
    if (!artist) return;
    if (artist === this.artist && album.escapedName === this.album) return;
    this._go(browseUrl(artist, album.escapedName), true);
  }

  // Following the playing track ---------------------------------------------

  private _settingChanged = ({ setting, value }: SettingChange) => {
    if (setting !== 'followTrack') return;
    this.followTrack = !!value;
    if (this.followTrack) {
      this.followedId = undefined;
      void this._follow(this.playback.value?.currentTrack);
    }
  };

  private async _trackChanged({ track }: PlayerTrackUpdate) {
    if (!this.followTrack || !track?.id || track.id === this.followedId) return;
    await this._follow(track, this.followedId !== undefined);
  }

  /**
   * Selects the playing track's album, and once it shows, scrolls each
   * column so the artist, the album and the track are all in view.
   */
  private async _follow(track: Track | undefined, smooth = false) {
    if (!track?.id) return;
    this.followedId = track.id;
    // the player's track is a copy: the library's knows its album artist
    const album = (await musicdb).tracks[track.id]?.album ?? track.album;
    const artist = album?.artist?.escapedName;
    if (!album || !artist) return;
    this.pendingTrack = {
      id: track.id,
      artist,
      album: album.escapedName,
      smooth,
    };
    if (artist === this.artist && album.escapedName === this.album) {
      this.requestUpdate();
    } else {
      this._go(browseUrl(artist, album.escapedName), true);
    }
  }

  private _revealPendingTrack(changed: PropertyValues<this>) {
    const pending = this.pendingTrack;
    if (!pending) return;
    if (pending.artist !== this.artist || pending.album !== this.album) {
      // browsing elsewhere in the meantime cancels it
      if (changed.has('artist') || changed.has('album')) {
        this.pendingTrack = undefined;
      }
      return;
    }
    this.pendingTrack = undefined;
    const track = this.trackItems.findIndex(
      item => !isDisc(item) && item.id === pending.id,
    );
    // in the middle, so what comes next shows below it
    const behavior = pending.smooth ? followScroll(this) : 'auto';
    if (this.active.artists >= 0) {
      this._reveal('artists', this.active.artists, 'center', behavior);
    }
    if (this.active.albums >= 0) {
      this._reveal('albums', this.active.albums, 'center', behavior);
    }
    if (track >= 0) this._reveal('tracks', track, 'center', behavior);
  }

  private async _playTrack(track: Track) {
    const album = this.selectedAlbum;
    if (!album) return;
    await playAlbum(album, track);
    await this.playlist?.refresh();
  }

  /**
   * Selects or plays the item. Returns the selection the router will change,
   * if any: the next column shows once it has.
   */
  private _activate(column: Column, index: number): Awaited | undefined {
    this.active = { ...this.active, [column]: index };
    if (column === 'artists') {
      const item = this.artistItems[index];
      if (!item || isLetter(item) || item.key === this.artist) return;
      this._selectArtist(item);
      return { property: 'artist', value: item.key };
    }
    if (column === 'albums') {
      const album = this.albums[index];
      if (!album || album.escapedName === this.album) return;
      this._selectAlbum(album);
      return { property: 'album', value: album.escapedName };
    }
    const item = this.trackItems[index];
    if (item && !isDisc(item)) void this._playTrack(item);
    return undefined;
  }

  // Keyboard ---------------------------------------------------------------

  private _model(column: Column): ListboxModel {
    switch (column) {
      case 'artists': {
        const items = this.artistItems;
        return {
          length: items.length,
          isOption: i => !isLetter(items[i]),
          labelAt: i => {
            const item = items[i];
            return isLetter(item) ? '' : item.name;
          },
        };
      }
      case 'albums': {
        const albums = this.albums;
        return {
          length: albums.length,
          isOption: () => true,
          labelAt: i => albums[i].name,
        };
      }
      case 'tracks': {
        const items = this.trackItems;
        return {
          length: items.length,
          isOption: i => !isDisc(items[i]),
          labelAt: i => {
            const item = items[i];
            return isDisc(item) ? '' : item.title;
          },
        };
      }
    }
  }

  private _onKeydown(column: Column, event: KeyboardEvent) {
    this._cancelFocus();
    const model = this._model(column);
    // up from the first row goes to the column's filter
    if (
      column !== 'tracks' &&
      event.key === 'ArrowUp' &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      this.active[column] <= firstOption(model)
    ) {
      event.preventDefault();
      this._filterInput(column)?.focus();
      return;
    }
    const action = this.keys.action(event, model, this.active[column]);
    if (!action) return;
    event.preventDefault();
    const position = COLUMNS.indexOf(column);
    switch (action.type) {
      case 'move':
        this.active = { ...this.active, [column]: action.index };
        this._reveal(column, action.index);
        break;
      case 'activate': {
        const waitFor = this._activate(column, action.index);
        if (column !== 'tracks')
          this._focusColumn(COLUMNS[position + 1], waitFor);
        break;
      }
      case 'next': {
        if (column === 'tracks') break;
        const waitFor =
          this.active[column] >= 0
            ? this._activate(column, this.active[column])
            : undefined;
        this._focusColumn(COLUMNS[position + 1], waitFor);
        break;
      }
      case 'previous':
        if (position > 0) this._focusColumn(COLUMNS[position - 1]);
        break;
    }
  }

  // Filtering --------------------------------------------------------------

  private _filterInput(column: FilterColumn) {
    return this.renderRoot.querySelector<HTMLInputElement>(`#${column}-filter`);
  }

  private _setFilter(column: FilterColumn, value: string) {
    this._cancelFocus();
    this.filter = { ...this.filter, [column]: value };
  }

  /**
   * In a filter: Down goes to the list, Enter chooses the first match and
   * goes on to the next column, Escape clears the filter, or when it is
   * empty goes back to the list.
   */
  private _filterKeydown(column: FilterColumn, event: KeyboardEvent) {
    const next = COLUMNS[COLUMNS.indexOf(column) + 1];
    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault();
        const first = firstOption(this._model(column));
        if (this.filter[column] && first >= 0) {
          this.active = { ...this.active, [column]: first };
        }
        this._focusColumn(column);
        break;
      }
      case 'Enter': {
        event.preventDefault();
        const first = firstOption(this._model(column));
        if (first < 0) break;
        this._focusColumn(next, this._activate(column, first));
        break;
      }
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        if (this.filter[column]) this._setFilter(column, '');
        else this._focusColumn(column);
        break;
    }
  }

  /**
   * Emptying a filter brings back the whole list, scrolled wherever it
   * was: the selection shows again, in the middle of its column.
   */
  private _revealAfterClearedFilter(changed: PropertyValues<this>) {
    const before = (changed as Map<PropertyKey, unknown>).get('filter') as
      Record<FilterColumn, string> | undefined;
    if (!before) return;
    for (const column of ['artists', 'albums'] as const) {
      const index = this.active[column];
      if (before[column] && !this.filter[column] && index >= 0) {
        this._reveal(column, index, 'center');
      }
    }
  }

  private _renderFilter(column: FilterColumn, label: string, disabled = false) {
    return html`<div class="filter">
      ${searchIcon}
      <input
        type="search"
        id="${column}-filter"
        placeholder="${label}…"
        aria-label=${label}
        aria-controls=${column}
        autocomplete="off"
        enterkeyhint="go"
        ?disabled=${disabled}
        .value=${live(this.filter[column])}
        @input=${(e: InputEvent) =>
          this._setFilter(column, (e.target as HTMLInputElement).value)}
        @keydown=${(e: KeyboardEvent) => this._filterKeydown(column, e)}
      />
    </div>`;
  }

  private _list(column: Column) {
    return this.renderRoot.querySelector<HTMLElement>(`#${column}`);
  }

  /**
   * Focuses a column after the next render, or, when a selection is on its
   * way, once the router has set it: before that the column still shows the
   * previous artist's albums or album's tracks.
   */
  private _focusColumn(column: Column, waitFor?: Awaited) {
    this.focusAfter = { column, waitFor };
    this.requestUpdate();
  }

  /**
   * The user went on to something else (typed in a filter, pressed a key in
   * a list, clicked): a focus still waiting for the router is dropped, or it
   * would take the focus away from them once the selection comes.
   */
  private _cancelFocus() {
    this.focusAfter = undefined;
  }

  private _applyFocus(changed: PropertyValues<this>) {
    const focus = this.focusAfter;
    if (!focus) return;
    const { waitFor } = focus;
    if (waitFor && this[waitFor.property] !== waitFor.value) {
      // the router went elsewhere (Back, the playing track): not ours
      if (changed.has(waitFor.property)) this.focusAfter = undefined;
      return;
    }
    this.focusAfter = undefined;
    const { column } = focus;
    if (this.active[column] < 0) {
      const first = firstOption(this._model(column));
      if (first >= 0) this.active = { ...this.active, [column]: first };
    }
    this._list(column)?.focus();
    if (this.active[column] >= 0) this._reveal(column, this.active[column]);
  }

  private _reveal(
    column: Column,
    index: number,
    block: ScrollLogicalPosition = 'nearest',
    behavior: ScrollBehavior = 'auto',
  ) {
    if (column === 'artists') {
      void this._revealArtist(index, { block, behavior });
      return;
    }
    this.renderRoot
      .querySelector(`#${column}-${index}`)
      ?.scrollIntoView({ block, behavior });
  }

  /** A reveal of an artist that waits for the virtualizer to know it. */
  private artistReveal?: AbortController;
  /**
   * Scrolls an artist into view. The virtualizer takes new items in its own
   * update, after this one: until then it knows the rows from before, such
   * as those a filter left. And it takes them only once its layout has
   * loaded, some updates later: on opening the page, or when the list comes
   * back after no artist matched, it does not know the row yet. Then it
   * reveals the row as soon as the virtualizer lays out its rows
   * (rangeChanged).
   */
  private async _revealArtist(index: number, options: ScrollIntoViewOptions) {
    this.artistReveal?.abort();
    const pending = new AbortController();
    this.artistReveal = pending;
    const list = this.artistList;
    if (!list) return;
    await list.updateComplete;
    if (pending.signal.aborted) return;
    const row = list.element(index);
    if (row) {
      pending.abort();
      row.scrollIntoView(options);
      return;
    }
    list.addEventListener(
      'rangeChanged',
      () => {
        const row = list.element(index);
        if (!row) return;
        pending.abort();
        row.scrollIntoView(options);
      },
      { signal: pending.signal },
    );
  }

  // The divider --------------------------------------------------------------

  private _setSplit(split: number, save = true) {
    this.split = clampSplit(split);
    if (save) void setSetting('browseSplit', this.split);
  }

  /** Dragging the divider sets the panes' height; letting go keeps it. */
  private _dragDivider(event: PointerEvent) {
    if (event.button !== 0 || !this.columns) return;
    event.preventDefault();
    const handle = event.currentTarget as HTMLElement;
    const top = this.columns.getBoundingClientRect().top;
    handle.setPointerCapture(event.pointerId);
    const controller = new AbortController();
    const { signal } = controller;
    handle.addEventListener(
      'pointermove',
      (move: PointerEvent) =>
        this._setSplit(((move.clientY - top) / innerHeight) * 100, false),
      { signal },
    );
    const end = () => {
      controller.abort();
      this._setSplit(this.split);
    };
    handle.addEventListener('pointerup', end, { signal });
    handle.addEventListener('pointercancel', end, { signal });
  }

  private _dividerKeydown(event: KeyboardEvent) {
    const next: Record<string, number> = {
      ArrowUp: this.split - SPLIT.step,
      ArrowDown: this.split + SPLIT.step,
      PageUp: this.split - SPLIT.step * 5,
      PageDown: this.split + SPLIT.step * 5,
      Home: SPLIT.min,
      End: SPLIT.max,
    };
    if (!(event.key in next)) return;
    event.preventDefault();
    this._setSplit(next[event.key]);
  }

  private _renderDivider() {
    return html`<div
      class="divider"
      role="separator"
      tabindex="0"
      aria-orientation="horizontal"
      aria-label="Resize the columns and the playlist"
      aria-valuemin=${SPLIT.min}
      aria-valuemax=${SPLIT.max}
      aria-valuenow=${this.split}
      title="Drag to resize, double-click to reset"
      @pointerdown=${this._dragDivider}
      @keydown=${this._dividerKeydown}
      @dblclick=${() => this._setSplit(DEFAULT_SETTINGS.browseSplit)}
    ></div>`;
  }

  // Jumping ----------------------------------------------------------------

  private _jumpTo({ label: letter }: JumpEvent) {
    const index = this.artistItems.findIndex(
      item => isLetter(item) && item.header === letter,
    );
    if (index < 0) return;
    this.artistList?.element(index)?.scrollIntoView({ block: 'start' });
    this.active = { ...this.active, artists: index + 1 };
    this._list('artists')?.focus();
  }

  // Rendering --------------------------------------------------------------

  private _optionAttributes(column: Column, index: number, selected: boolean) {
    return {
      id: `${column}-${index}`,
      selected: selected ? 'true' : 'false',
      active: this.active[column] === index,
    };
  }

  private _activeDescendant(column: Column) {
    const index = this.active[column];
    return index >= 0 ? `${column}-${index}` : undefined;
  }

  private _renderArtist = (item: ArtistItem, index: number) => {
    if (isLetter(item)) {
      return html`<div
        class="header letter ${index === 0 ? 'first' : ''}"
        role="presentation"
      >
        <button
          type="button"
          tabindex="-1"
          title="Jump to another letter"
          @click=${() => this.jumplist?.open(item.header)}
        >
          ${item.header}
        </button>
        <span class="small muted">${item.count}</span>
      </div>`;
    }
    const { id, selected, active } = this._optionAttributes(
      'artists',
      index,
      item.key === this.artist,
    );
    return html`<div
      role="option"
      id=${id}
      aria-selected=${selected}
      ?data-active=${active}
      @click=${() => this._activate('artists', index)}
    >
      <span class="name">${item.name}</span>
      <span class="count small muted">${item.albums.length}</span>
    </div>`;
  };

  private _renderArtists() {
    return html`<section
      class="column"
      id="column-artists"
      aria-labelledby="artists-title"
    >
      <div class="column-header frosted-glass">
        <h2 id="artists-title">Artists</h2>
        ${this._renderFilter('artists', 'Filter artists')}
      </div>
      ${
        this.filter.artists && !this.artistItems.length
          ? html`<p class="empty">No artists match</p>`
          : this._renderArtistList()
      }
      <jump-list
        label="Jump to letter"
        .labels=${this.letters}
        @jump=${this._jumpTo}
      ></jump-list>
    </section>`;
  }

  private _renderArtistList() {
    return html`<lit-virtualizer
      id="artists"
      scroller
      role="listbox"
      tabindex="0"
      aria-labelledby="artists-title"
      aria-activedescendant=${ifDefined(this._activeDescendant('artists'))}
      .items=${this.artistItems}
      .renderItem=${
        // a new function each render, so the rows show the keyboard
        // position and selection: the virtualizer only redraws for that
        (item: ArtistItem, index: number) => this._renderArtist(item, index)
      }
      @keydown=${(e: KeyboardEvent) => this._onKeydown('artists', e)}
    ></lit-virtualizer>`;
  }

  private _renderAlbum(album: Album, index: number) {
    const { id, selected, active } = this._optionAttributes(
      'albums',
      index,
      album.escapedName === this.album,
    );
    return html`<li
      role="option"
      id=${id}
      aria-selected=${selected}
      ?data-active=${active}
      @click=${() => this._activate('albums', index)}
    >
      <album-art
        artist=${this.selectedArtist?.name ?? ''}
        album=${album.name}
        mbid=${album.mbid}
        dimension="80"
        static
      ></album-art>
      <span class="details">
        <span class="album-name">${album.name}</span>
        <span class="small muted">${year(album) || nothing}</span>
      </span>
      <span class="count small muted">${album.tracks.length}</span>
    </li>`;
  }

  private _renderAlbums() {
    const artist = this.selectedArtist;
    return html`<section
      class="column"
      id="column-albums"
      aria-labelledby="albums-title"
    >
      <div class="column-header frosted-glass">
        <div class="title">
          <h2 id="albums-title">${artist?.name ?? 'Albums'}</h2>
          <plugin-page-actions
            point="artistActions"
            .subject=${artistSubject(artist)}
          ></plugin-page-actions>
        </div>
        ${this._renderFilter('albums', 'Filter albums', !artist)}
      </div>
      ${
        artist && this.filter.albums && !this.albums.length
          ? html`<p class="empty">No albums match</p>`
          : artist
            ? html`<ul
                id="albums"
                role="listbox"
                tabindex="0"
                aria-labelledby="albums-title"
                aria-activedescendant=${ifDefined(
                  this._activeDescendant('albums'),
                )}
                @keydown=${(e: KeyboardEvent) => this._onKeydown('albums', e)}
                @art=${() => void this._pinAccent()}
              >
                ${this.albums.map((album, index) =>
                  this._renderAlbum(album, index),
                )}
              </ul>`
            : html`<p class="empty">Choose an artist</p>`
      }
    </section>`;
  }

  private _renderTrack(item: TrackItem, index: number) {
    if (isDisc(item)) {
      return html`<li class="header" role="presentation">
        Disc ${item.disc}
      </li>`;
    }
    const { id, active } = this._optionAttributes('tracks', index, false);
    return html`<li
      role="option"
      class="track-option"
      id=${id}
      aria-selected="false"
      ?data-active=${active}
      @click=${() => this._activate('tracks', index)}
    >
      <track-in-list
        .track=${item}
        type="album"
        context="album"
        in-listbox
        class="${item.isPlaying || item.isPaused ? 'active' : ''}"
      ></track-in-list>
    </li>`;
  }

  /**
   * The album at a glance in the header: its art beside both rows, and in
   * the second row, where the other columns have their filter, year, tracks,
   * length, format and album gain on one line. A narrow column cuts the line
   * off; its title has it all.
   */
  private _renderAlbumMeta(album: Album) {
    const artist = album.artist?.albumArtist || album.artist?.name || '';
    const tracks = album.tracks.length;
    const discs = Object.keys(album.discs ?? {}).length;
    const length = album.tracks.reduce(
      (total, { duration }) => total + (duration || 0),
      0,
    );
    const facts = [
      year(album) ? String(year(album)) : '',
      `${tracks} track${tracks === 1 ? '' : 's'}`,
      discs > 1 ? `${discs} discs` : '',
      formatDuration(length),
      album.type ? album.type.toUpperCase() : '',
      Number.isFinite(album.albumGain) ? `Gain ${album.albumGain} dB` : '',
    ].filter(Boolean);
    return html`<album-art
        class="header-art"
        artist=${artist}
        album=${album.name}
        mbid=${album.mbid}
        dimension="160"
        static
        role="button"
        tabindex="0"
        aria-label="Show the album art"
        @click=${this._openOverlay}
        @keydown=${this._overlayKey}
      ></album-art>
      <span class="facts small" title=${facts.join(' • ')}>
        ${facts.join(' • ')}
      </span>`;
  }

  /**
   * The album art in the tracks header opens it large, with what is playing
   * below it if Preferences say so: the overlay reads that setting itself.
   */
  private _openOverlay() {
    this._zoomFrom('header');
    this.renderRoot
      .querySelector<AlbumArtOverlay>('#column-tracks album-art-overlay')
      ?.open();
  }

  /**
   * The art that grows into the album art overlay needs the album-art view
   * transition name, and only one art on the page may have it: the
   * playlist's, or the tracks header's while that is the one opened. Set
   * straight on the DOM, so it is in place before the overlay's transition
   * starts, without waiting for a render.
   */
  private _zoomFrom = (source: 'header' | 'playlist') => {
    this.playlist?.setAttribute(
      'exportparts',
      source === 'playlist' ? 'album-art' : '',
    );
    const art = this.renderRoot.querySelector('.header-art');
    if (source === 'header') art?.setAttribute('part', 'album-art');
    else art?.removeAttribute('part');
  };
  /** Any press in the playlist hands the name back to its art first. */
  private _playlistPress = {
    handleEvent: () => this._zoomFrom('playlist'),
    capture: true,
  };

  private _overlayKey(event: KeyboardEvent) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    this._openOverlay();
  }

  private _renderTracks() {
    const album = this.selectedAlbum;
    return html`<section
      class="column"
      id="column-tracks"
      aria-labelledby="tracks-title"
    >
      <div class="column-header frosted-glass ${album ? 'with-album' : ''}">
        <div class="title">
          <h2 id="tracks-title">
            ${
              album
                ? html`<app-link href=${album.url()} title="Open the album page"
                    >${album.name}</app-link
                  >`
                : 'Tracks'
            }
          </h2>
          <plugin-page-actions
            point="albumActions"
            .subject=${albumSubject(album)}
          ></plugin-page-actions>
        </div>
        ${album ? this._renderAlbumMeta(album) : nothing}
      </div>
      ${
        album
          ? html`<album-art-overlay
              exportparts="album-art"
              artist=${album.artist?.albumArtist || album.artist?.name || ''}
              album=${album.name}
              mbid=${album.mbid}
            ></album-art-overlay>`
          : nothing
      }
      ${
        album
          ? html`<ul
              id="tracks"
              role="listbox"
              tabindex="0"
              aria-labelledby="tracks-title"
              aria-activedescendant=${ifDefined(
                this._activeDescendant('tracks'),
              )}
              @keydown=${(e: KeyboardEvent) => this._onKeydown('tracks', e)}
            >
              ${this.trackItems.map((item, index) =>
                this._renderTrack(item, index),
              )}
            </ul>`
          : html`<p class="empty">
              ${this.selectedArtist ? 'Choose an album' : nothing}
            </p>`
      }
    </section>`;
  }

  render() {
    return html`<div
        class="columns"
        style=${styleMap({ '--split': String(this.split) })}
        @pointerdown=${this._cancelFocus}
      >
        ${this._renderArtists()} ${this._renderAlbums()} ${this._renderTracks()}
      </div>
      ${this._renderDivider()}
      <browse-playlist
        exportparts="album-art"
        @pointerdown=${this._playlistPress}
        @keydown=${this._playlistPress}
        @playing-album=${this._selectPlayingAlbum}
      ></browse-playlist>
      <p class="too-narrow">
        Browsing with columns needs a wider window.
        <app-link href="/artists">Go to Artists</app-link>
      </p>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'browse-view': BrowseView;
  }
}
