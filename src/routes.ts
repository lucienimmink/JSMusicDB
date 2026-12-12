import { Routes } from '@lit-labs/router';
import { html, type TemplateResult } from 'lit';
import { LitMusicdb } from './LitMusicdb.js';
import { navigationService } from './services/navigation-service';

const renderCallback = (
  html: TemplateResult,
  url: string,
  controller: LitMusicdb,
) => {
  const pattern = new URLPattern({ pathname: url });
  if (!pattern.test(controller?.route, location.origin)) return;
  navigationService.requestMenu('close');
  const htmlElement = document.querySelector('html');
  if (url === '/playing') {
    htmlElement?.classList.add('np');
  } else {
    htmlElement?.classList.remove('np');
  }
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

// One template for every settings route, so moving between its pages keeps
// the same element.
const settings = (page = '') =>
  html`<update-alert></update-alert
    ><settings-nav .page=${page}></settings-nav>`;
const enterSettings = async () => {
  await Promise.all([
    import('./components/settings/settings'),
    import('./components/alerts/update-alert'),
  ]);
  return true;
};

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
      name: 'settings',
      path: '/settings',
      render: () => renderCallback(settings(), '/settings', controller),
      enter: enterSettings,
    },
    {
      name: 'settings-page',
      pattern: new URLPattern({ pathname: '/settings/:page' }),
      render: props =>
        renderCallback(settings(props.page), '/settings/:page', controller),
      enter: enterSettings,
    },
    {
      name: 'years',
      path: '/years',
      render: () => {
        return renderCallback(
          html`<years-nav
            exportparts="album-art"
            .hasVisiblePlayer=${controller.showPlayer}
          ></years-nav>`,
          '/years',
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
      name: 'letters',
      path: '/letters',
      render: () => {
        return renderCallback(
          html`<letters-nav
            .hasVisiblePlayer=${controller.showPlayer}
          ></letters-nav>`,
          '/letters',
          controller,
        );
      },
      enter: async () => {
        await import('./components/letters/letters');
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
      name: 'playing',
      path: '/playing',
      render: () => {
        return renderCallback(
          html`<now-playing></now-playing>`,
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
