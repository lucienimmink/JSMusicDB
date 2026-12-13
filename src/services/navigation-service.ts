import { browseUrl } from '../utils/browse-index';
import { parentOf } from '../utils/views';
import { TypedEventTarget } from './typed-event-target';

export type MenuAction = 'open' | 'close' | 'toggle';

/** The dialogs the main menu opens. */
export type DialogName = 'preferences' | 'about' | 'shortcuts';

export interface NowPlayingTitle {
  title: string | null;
  artist: string | null;
}

export interface NavigationEvents {
  'title-change': NowPlayingTitle;
  /** Asks the search bar to open, close or toggle. */
  'search-request': { action: MenuAction };
  /** The search bar opened or closed. */
  'search-change': { open: boolean };
  /** Asks the search results to take the focus. */
  'search-focus': Record<string, never>;
  /** Asks for a dialog, and for preferences the page to show. */
  'dialog-request': { dialog: DialogName; page?: string };
}

const SETTINGS_ROUTE = /^\/settings(?:\/([^/?#]+))?\/?$/;

/**
 * The dialog that an old preferences address opens: /settings and
 * /settings/:page are dialogs over Home now, /settings/about is the About
 * dialog, and the local scrobble cache is part of Preferences › Accounts.
 * Null for any other address.
 */
export function dialogForRoute(
  path: string,
): { dialog: DialogName; page?: string } | null {
  if (/^\/scrobble-cache\/?$/.test(path)) {
    return { dialog: 'preferences', page: 'accounts' };
  }
  const match = SETTINGS_ROUTE.exec(path);
  if (!match) return null;
  const page = match[1];
  if (page === 'about') return { dialog: 'about' };
  return page ? { dialog: 'preferences', page } : { dialog: 'preferences' };
}

interface ArtistLocation {
  letter?: { escapedLetter?: string } | null;
  escapedName?: string;
}
interface TrackLocation {
  id?: string;
  artist?: ArtistLocation | null;
  album?: { escapedName?: string } | null;
}

const inColumnBrowser = () =>
  /^\/browse(\/|$)/.test(globalThis.location?.pathname ?? '');

/** An artist's page; in the column browser, the artist selected there. */
export const artistPath = (artist: ArtistLocation) =>
  inColumnBrowser()
    ? browseUrl(artist.escapedName)
    : `/letter/${artist.letter?.escapedLetter}/artist/${artist.escapedName}`;

/** A track's album, scrolled to the track; in the column browser, its album
 *  artist and album selected there. */
export const trackAlbumPath = ({ artist, album, id }: TrackLocation) =>
  inColumnBrowser()
    ? browseUrl(artist?.escapedName, album?.escapedName)
    : `${artistPath(artist ?? {})}/album/${album?.escapedName}?id=${id}`;

/** A navigation that a newer one replaced, which is nothing to report. */
const ignoreAbort = (error: unknown) => {
  if (error instanceof DOMException && error.name === 'AbortError') return;
  console.error('Navigation failed:', error);
};

/**
 * Moves around the app with the Navigation API: the app shell intercepts
 * every navigation, from here, from links and from Back and Forward.
 */
export class NavigationService extends TypedEventTarget<NavigationEvents> {
  constructor(
    private readonly root: () => HTMLElement | undefined,
    private readonly history: () => Navigation | undefined = () =>
      globalThis.navigation,
  ) {
    super();
  }

  /** Goes to `path`; with `replace`, in place of the current entry. */
  navigate(path: string, { replace = false } = {}) {
    const navigation = this.history();
    if (!navigation) return;
    const { committed, finished } = navigation.navigate(path, {
      history: replace ? 'replace' : 'auto',
    });
    committed?.catch(ignoreAbort);
    finished?.catch(ignoreAbort);
  }

  showTrackAlbum(track: TrackLocation) {
    this.navigate(trackAlbumPath(track), { replace: true });
  }

  openDialog(dialog: DialogName, page?: string) {
    this.emit('dialog-request', { dialog, page });
  }

  /**
   * One page up, for the back button: Back, while the page before is this
   * app's, or else the page's parent in place of it.
   */
  goBack(route: string) {
    // the Navigation API lists only this app's own entries
    const navigation = this.history();
    if (navigation?.canGoBack) {
      navigation.back().finished?.catch(ignoreAbort);
      return;
    }
    this.navigate(parentOf(route), { replace: true });
  }

  private _searchOpen = false;
  /** Whether the search bar is open. */
  get searchOpen() {
    return this._searchOpen;
  }

  requestSearch(action: MenuAction = 'toggle') {
    this.emit('search-request', { action });
  }

  setSearchOpen(open: boolean) {
    if (open === this._searchOpen) return;
    this._searchOpen = open;
    this.emit('search-change', { open });
  }

  private searchFocusPending = false;
  /**
   * Moves the focus to the first search result: now, if the results are
   * there, or as soon as they are.
   */
  focusSearchResults() {
    this.searchFocusPending = true;
    this.emit('search-focus', {});
  }

  /** True once after focusSearchResults(), for the results to act on. */
  takeSearchFocus() {
    const pending = this.searchFocusPending;
    this.searchFocusPending = false;
    return pending;
  }

  /** Now playing never scrolls the page: there it is left alone. */
  setScrollLocked(locked: boolean) {
    const html = this.root();
    if (!html || html.matches(':has(lit-musicdb[playing])')) return;
    html.classList.toggle('noscroll', locked);
  }

  setNowPlayingTitle(title: NowPlayingTitle) {
    this.emit('title-change', title);
  }
}

export const navigationService = new NavigationService(() =>
  typeof document === 'undefined' ? undefined : document.documentElement,
);
