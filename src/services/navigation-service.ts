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
  navigate: { path: string };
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

interface TrackLocation {
  id?: string;
  artist?: {
    letter?: { escapedLetter?: string } | null;
    escapedName?: string;
  } | null;
  album?: { escapedName?: string } | null;
}

export class NavigationService extends TypedEventTarget<NavigationEvents> {
  constructor(private readonly root: () => HTMLElement | undefined) {
    super();
  }

  navigate(path: string) {
    this.emit('navigate', { path });
  }

  showTrackAlbum(track: TrackLocation) {
    const { artist, album, id } = track;
    // the column browser selects the track's album artist and album instead
    if (/^\/browse(\/|$)/.test(globalThis.location?.pathname ?? '')) {
      const path = browseUrl(artist?.escapedName, album?.escapedName);
      history.replaceState({ path }, '', path);
      this.navigate(path);
      return;
    }
    const path = `/letter/${artist?.letter?.escapedLetter}/artist/${artist?.escapedName}/album/${album?.escapedName}`;
    history.replaceState({}, '', `${path}?id=${id}`);
    this.navigate(path);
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
    const { navigation } = globalThis as {
      navigation?: { canGoBack?: boolean };
    };
    if (navigation?.canGoBack) {
      globalThis.history.back();
      return;
    }
    const path = parentOf(route);
    globalThis.history.replaceState({ path }, '', path);
    this.navigate(path);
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

  setScrollLocked(locked: boolean) {
    const html = this.root();
    if (!html || html.classList.contains('np')) return;
    html.classList.toggle('noscroll', locked);
  }

  setNowPlayingTitle(title: NowPlayingTitle) {
    this.emit('title-change', title);
  }
}

export const navigationService = new NavigationService(() =>
  typeof document === 'undefined' ? undefined : document.documentElement,
);
