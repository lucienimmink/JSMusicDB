import { Routes } from '@lit-labs/router';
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

const renderCallback = (
  html: TemplateResult,
  url: string,
  controller: LitMusicdb,
) => {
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
  return html;
};

// The column browser: /browse, /browse/:artist and /browse/:artist/:album.
const BROWSE = '/browse{/:artist}?{/:album}?';
// Listening history, with the period in the address: /history/month.
const HISTORY = '/history{/:period}?';
// A plugin's pages: /plugins/lyrics, /plugins/lyrics/settings and so on.
const PLUGIN = '/plugins/:plugin{/*}?';

export default (controller: LitMusicdb) =>
  new Routes(controller, [
    {
      name: 'home',
      path: '/',
      render: () => {
        return renderCallback(
          html`<home-nav exportparts="album-art"></home-nav>`,
          '/',
          controller,
        );
      },
      enter: async () => {
        await import('./components/home/home.js');
        return true;
      },
    },
    {
      name: 'letter',
      path: '/letter/:letter',
      render: props => {
        return renderCallback(
          html`<artists-in-letter
            .letter="${props?.letter ?? ''}"
          ></artists-in-letter>`,
          '/letter/:letter',
          controller,
        );
      },
      enter: async () => {
        await import('./components/letter/letter');
        return true;
      },
    },
    {
      name: 'artist',
      pattern: new URLPattern({
        pathname: '/letter/:letter/artist/:artist',
      }),
      render: props => {
        return renderCallback(
          html`<release-alert .artist="${props.artist ?? ''}"></release-alert>
            <albums-in-artist
              exportparts="album-art"
              .artist="${props.artist ?? ''}"
            ></albums-in-artist>`,
          '/letter/:letter/artist/:artist',
          controller,
        );
      },
      enter: async () => {
        await Promise.all([
          import('./components/artist/artist'),
          import('./components/alerts/release-alert'),
        ]);
        return true;
      },
    },
    {
      name: 'album',
      pattern: new URLPattern({
        pathname: '/letter/:letter/artist/:artist/album/:album',
      }),
      render: props => {
        return renderCallback(
          html`<tracks-in-album
            exportparts="album-art"
            .artist="${props.artist ?? ''}"
            .album="${props.album ?? ''}"
          ></tracks-in-album>`,
          '/letter/:letter/artist/:artist/album/:album',
          controller,
        );
      },
      enter: async () => {
        await import('./components/album/album');
        return true;
      },
    },
    {
      name: 'browse',
      pattern: new URLPattern({ pathname: BROWSE }),
      render: props =>
        renderCallback(
          html`<browse-view
            exportparts="album-art"
            .artist=${props.artist ?? ''}
            .album=${props.album ?? ''}
          ></browse-view>`,
          BROWSE,
          controller,
        ),
      enter: async () => {
        await import('./components/browse/browse-view');
        return true;
      },
    },
    {
      // the Albums view, grouped by year
      name: 'years',
      path: ALBUMS_BY_YEAR,
      render: () => {
        return renderCallback(
          html`<years-nav
            exportparts="album-art"
            .hasVisiblePlayer=${controller.showPlayer}
          ></years-nav>`,
          ALBUMS_BY_YEAR,
          controller,
        );
      },
      enter: async () => {
        await import('./components/years/years');
        return true;
      },
    },
    {
      name: 'artists',
      path: '/artists',
      render: () => {
        return renderCallback(
          html`<artists-nav
            .hasVisiblePlayer=${controller.showPlayer}
          ></artists-nav>`,
          '/artists',
          controller,
        );
      },
      enter: async () => {
        await import('./components/artists/artists');
        return true;
      },
    },
    {
      name: 'albums',
      path: '/albums',
      render: () => {
        return renderCallback(
          html`<albums-nav
            exportparts="album-art"
            .hasVisiblePlayer=${controller.showPlayer}
          ></albums-nav>`,
          '/albums',
          controller,
        );
      },
      enter: async () => {
        await import('./components/albums/albums');
        return true;
      },
    },
    {
      name: 'playlists',
      path: '/playlists',
      render: () => {
        return renderCallback(
          html`<playlists-nav></playlists-nav>`,
          '/playlists',
          controller,
        );
      },
      enter: async () => {
        await import('./components/playlists/playlists');
        return true;
      },
    },
    {
      name: 'playlist',
      pattern: new URLPattern({
        pathname: '/playlists/:playlist',
      }),
      render: props => {
        return renderCallback(
          html`<playlists-nav
            .playlistId="${props.playlist ?? ''}"
          ></playlists-nav>`,
          '/playlists/:playlist',
          controller,
        );
      },
      enter: async () => {
        await import('./components/playlists/playlists');
        return true;
      },
    },
    {
      name: 'search',
      pattern: new URLPattern({
        pathname: '/search/:query',
      }),
      render: props => {
        return renderCallback(
          html`<search-nav
            exportparts="album-art"
            .query="${props?.query ?? ''}"
          ></search-nav>`,
          '/search/:query',
          controller,
        );
      },
      enter: async () => {
        await import('./components/search/search');
        return true;
      },
    },
    {
      name: 'history',
      pattern: new URLPattern({ pathname: HISTORY }),
      render: props =>
        renderCallback(
          html`<history-nav .period=${props.period ?? ''}></history-nav>`,
          HISTORY,
          controller,
        ),
      enter: async () => {
        await import('./components/history/history');
        return true;
      },
    },
    {
      // the Plugins view: the pages plugins add
      name: 'plugins',
      path: '/plugins',
      render: () =>
        renderCallback(
          html`<plugins-view></plugins-view>`,
          '/plugins',
          controller,
        ),
      enter: async () => {
        await import('./components/plugins/plugins-view');
        return true;
      },
    },
    {
      name: 'plugin',
      pattern: new URLPattern({ pathname: PLUGIN }),
      render: () =>
        renderCallback(
          html`<plugin-page .route=${controller.outletRoute}></plugin-page>`,
          PLUGIN,
          controller,
        ),
      enter: async () => {
        await import('./components/plugins/plugin-page');
        return true;
      },
    },
    {
      name: 'playing',
      path: '/playing',
      render: () => {
        return renderCallback(
          html`<now-playing exportparts="np-art"></now-playing>`,
          '/playing',
          controller,
        );
      },
      enter: async () => {
        await import('./components/now-playing/now-playing.js');
        return true;
      },
    },
  ]);
