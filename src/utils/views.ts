/**
 * The app's views, as AdwViewStack pages behind a view switcher, and the
 * pages pushed onto them, as AdwNavigationView does. A top-level page
 * belongs to one view; an artist, an album, a letter, search results and
 * Now playing are pushed onto the view they were opened from.
 */
export type ViewId =
  'home' | 'browse' | 'artists' | 'albums' | 'playlists' | 'plugins';

export interface View {
  id: ViewId;
  title: string;
  /** Where the view starts. */
  href: string;
}

export const VIEWS: readonly View[] = [
  { id: 'home', title: 'Home', href: '/' },
  // with Browse with columns on, on wide screens: in place of Artists and
  // Albums (the view switcher's styles)
  { id: 'browse', title: 'Browse', href: '/browse' },
  { id: 'artists', title: 'Artists', href: '/artists' },
  { id: 'albums', title: 'Albums', href: '/albums' },
  { id: 'playlists', title: 'Playlists', href: '/playlists/current' },
  // only while an enabled plugin has a page (the view switcher's `plugins`)
  { id: 'plugins', title: 'Plugins', href: '/plugins' },
];

/** The Plugins view, which lists the pages plugins add. */
export const PLUGINS_VIEW = '/plugins';
/** A plugin's page, pushed onto the Plugins view. */
export const isPluginPage = (route = '') => route.startsWith('/plugins/');

/** The column browser's routes: /browse, /browse/:artist and so on. */
export const isBrowse = (route = '') =>
  route === '/browse' || route.startsWith('/browse/');

/** The column browser needs a wide window (see the browse styles). */
export const BROWSE_FITS = '(min-width: 1024px)';

/** The column browser is on screen: its route, in a window wide enough. */
export const showsColumnBrowser = (route = '') =>
  isBrowse(route) && matchMedia(BROWSE_FITS).matches;

/** Albums grouped by year, chosen in the Albums view's menu. */
export const ALBUMS_BY_YEAR = '/albums/by-year';

const TOP_LEVEL: [RegExp, ViewId][] = [
  [/^\/$/, 'home'],
  [/^\/artists\/?$/, 'artists'],
  // the column browser, with its selection in the path
  [/^\/browse(\/|$)/, 'browse'],
  [/^\/albums(\/by-year)?\/?$/, 'albums'],
  [/^\/playlists(\/|$)/, 'playlists'],
  [/^\/plugins\/?$/, 'plugins'],
];

/** The view of a top-level page, or null for a pushed page. */
export function topLevelView(route: string): ViewId | null {
  for (const [pattern, view] of TOP_LEVEL) {
    if (pattern.test(route)) return view;
  }
  return null;
}

/**
 * The view to mark for a page: its own for a top-level page; for a pushed
 * page, the view it was opened from, or where it belongs when it was opened
 * by its address.
 */
export function viewFor(route: string, from?: ViewId): ViewId {
  const own = topLevelView(route);
  if (own) return own;
  // a plugin's page always belongs to the Plugins view
  if (isPluginPage(route)) return 'plugins';
  if (from) return from;
  return route.startsWith('/letter/') ? 'artists' : 'home';
}

/** One page up: an album's artist, an artist's or letter's Artists view. */
export function parentOf(route: string): string {
  const album = /^(\/letter\/[^/]+\/artist\/[^/]+)\/album\//.exec(route);
  if (album) return album[1];
  if (route.startsWith('/letter/')) return '/artists';
  if (isPluginPage(route)) return PLUGINS_VIEW;
  return '/';
}

const ARTIST_OR_ALBUM =
  /^\/letter\/[^/]+\/artist\/([^/]+)(?:\/album\/([^/]+))?\/?$/;

/**
 * An artist's or album's page in the column browser, or null for any other
 * page: with Browse with columns on, they open there.
 */
export function browsePathFor(route: string): string | null {
  const match = ARTIST_OR_ALBUM.exec(route);
  if (!match) return null;
  const [, artist, album] = match;
  return album ? `/browse/${artist}/${album}` : `/browse/${artist}`;
}

/** Old addresses that now lead elsewhere, or null. */
export function redirectFor(route: string): string | null {
  if (/^\/letters\/?$/.test(route)) return '/artists';
  if (/^\/years\/?$/.test(route)) return ALBUMS_BY_YEAR;
  // listening history is a plugin; /history/month had the period in it
  const history = /^\/history(\/[^/]+)?\/?$/.exec(route);
  if (history) return `/plugins/history${history[1] ?? ''}`;
  return null;
}
