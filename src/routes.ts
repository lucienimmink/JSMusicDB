import { Routes, type RouteConfig } from '@lit-labs/router';
import { html, type TemplateResult } from 'lit';
import { LitMusicdb } from './LitMusicdb.js';
import { ALBUMS_BY_YEAR } from './utils/views';

/** Each route's pattern, made once. */
const patterns = new Map<string, URLPattern>();
const patternFor = (url: string) => {
  let pattern = patterns.get(url);
  if (!pattern) {
    pattern = new URLPattern({ pathname: url });
    patterns.set(url, pattern);
  }
  return pattern;
};

/** What a route shows, once its path matches the outlet's route. */
const show = (view: TemplateResult, url: string, controller: LitMusicdb) => {
  if (!patternFor(url).test(controller?.outletRoute, location.origin)) return;
  // Now playing: the page does not scroll (html:has(lit-musicdb[playing]))
  controller.toggleAttribute('playing', url === '/playing');
  const outletElement =
    controller.shadowRoot?.querySelector<HTMLElement>('#outlet');
  // only while a navigation's view transition runs: the app sets the name
  // when it starts one, and clears it when it is over
  if (outletElement?.style.viewTransitionName) {
    outletElement.style.viewTransitionName =
      url.includes('/playing') || url.includes('/playlists/') ? '' : 'outlet';
  }
  return view;
};

type Params = Record<string, string | undefined>;

/** A view of the app: its path, the module that defines it, loaded on the
 * way in, and what it shows. */
const route =
  (controller: LitMusicdb) =>
  (
    name: string,
    path: string,
    load: () => Promise<unknown>,
    view: (params: Params) => TemplateResult,
  ): RouteConfig => ({
    name,
    pattern: patternFor(path),
    render: params => show(view(params), path, controller),
    // false when the app went on to another page while this one loaded: the
    // router doesn't keep track, and the outlet would stay empty
    enter: async () => {
      const wanted = controller.outletRoute;
      await load();
      return controller.outletRoute === wanted;
    },
  });

// The column browser: /browse, /browse/:artist and /browse/:artist/:album.
const BROWSE = '/browse{/:artist}?{/:album}?';
// A plugin's pages: /plugins/lyrics, /plugins/lyrics/settings and so on.
const PLUGIN = '/plugins/:plugin{/*}?';

export default (controller: LitMusicdb) => {
  const view = route(controller);
  return new Routes(controller, [
    view(
      'home',
      '/',
      () => import('./components/home/home.js'),
      () => html`<home-nav exportparts="album-art"></home-nav>`,
    ),
    view(
      'letter',
      '/letter/:letter',
      () => import('./components/letter/letter'),
      ({ letter }) =>
        html`<artists-in-letter .letter=${letter ?? ''}></artists-in-letter>`,
    ),
    view(
      'artist',
      '/letter/:letter/artist/:artist',
      () =>
        Promise.all([
          import('./components/artist/artist'),
          import('./components/alerts/release-alert'),
        ]),
      ({ artist }) =>
        html`<release-alert .artist=${artist ?? ''}></release-alert>
          <albums-in-artist
            exportparts="album-art"
            .artist=${artist ?? ''}
          ></albums-in-artist>`,
    ),
    view(
      'album',
      '/letter/:letter/artist/:artist/album/:album',
      () => import('./components/album/album'),
      ({ artist, album }) =>
        html`<tracks-in-album
          exportparts="album-art"
          .artist=${artist ?? ''}
          .album=${album ?? ''}
        ></tracks-in-album>`,
    ),
    view(
      'browse',
      BROWSE,
      () => import('./components/browse/browse-view'),
      ({ artist, album }) =>
        html`<browse-view
          exportparts="album-art"
          .artist=${artist ?? ''}
          .album=${album ?? ''}
          .linked=${!!controller.browseLink}
        ></browse-view>`,
    ),
    // the Albums view, grouped by year
    view(
      'years',
      ALBUMS_BY_YEAR,
      () => import('./components/years/years'),
      () => html`<years-nav exportparts="album-art"></years-nav>`,
    ),
    view(
      'artists',
      '/artists',
      () => import('./components/artists/artists'),
      () => html`<artists-nav></artists-nav>`,
    ),
    view(
      'albums',
      '/albums',
      () => import('./components/albums/albums'),
      () => html`<albums-nav exportparts="album-art"></albums-nav>`,
    ),
    view(
      'playlists',
      '/playlists',
      () => import('./components/playlists/playlists'),
      () => html`<playlists-nav exportparts="album-art"></playlists-nav>`,
    ),
    view(
      'playlist',
      '/playlists/:playlist',
      () => import('./components/playlists/playlists'),
      ({ playlist }) =>
        html`<playlists-nav
          exportparts="album-art"
          .playlistId=${playlist ?? ''}
        ></playlists-nav>`,
    ),
    view(
      'search',
      '/search/:query',
      () => import('./components/search/search'),
      ({ query }) =>
        html`<search-nav
          exportparts="album-art"
          .query=${query ?? ''}
        ></search-nav>`,
    ),
    // the Plugins view: the pages plugins add
    view(
      'plugins',
      '/plugins',
      () => import('./components/plugins/plugins-view'),
      () => html`<plugins-view></plugins-view>`,
    ),
    view(
      'plugin',
      PLUGIN,
      () => import('./components/plugins/plugin-page'),
      () => html`<plugin-page .route=${controller.outletRoute}></plugin-page>`,
    ),
    view(
      'playing',
      '/playing',
      () => import('./components/now-playing/now-playing.js'),
      () =>
        html`<now-playing
          exportparts="np-art, np-panel, np-controls, np-seek, np-seek-handle, np-title, np-artist, np-play, np-previous, np-next"
        ></now-playing>`,
    ),
  ]);
};
