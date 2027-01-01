import { Task } from '@lit/task';
import { LitElement, html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import container from '../../styles/container';
import headers from '../../styles/headers';
import itemInList from '../../styles/item-in-list';
import pageTitle from '../../styles/page-title';
import search from '../../styles/search';
import searchMatch from '../../styles/search-match';
import smallMuted from '../../styles/small-muted';
import statusPage from '../../styles/status-page';
import trackList from '../../styles/track-list';
import { libraryContext, navigationContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import musicdb from '../musicdb';
import './../app-link/app-link';
import albumArtTransition from '../../styles/album-art-transition';
import type { Album, Artist, Track } from '../musicdb';
import { trackAlbumPath } from '../../services/navigation-service';
import { albumArtistName, artistName, countOf } from '../../utils/album-info';
import { SearchHighlight } from '../../utils/search-matches';
import '../album-art/album-art';
import { searchIcon } from '../icons/search';
import '../track/track';
import { renderTrackInList } from '../track/track-in-list-view';

const MAX = 100;

interface SearchResults<T> {
  list: T[];
  /** How many were found, of which the list has the first. */
  total: number;
}

interface SearchState {
  artists: SearchResults<Artist>;
  albums: SearchResults<Album>;
  tracks: SearchResults<Track>;
}

@customElement('search-nav')
export class SearchNav extends LitElement {
  private _query = '';

  @property()
  activeroute = '';

  set query(value: string) {
    const oldValue = this._query;
    this._query = decodeURIComponent(value);
    this.requestUpdate('query', oldValue);
  }
  @property()
  get query() {
    return this._query;
  }
  private readonly results = new Task(this, {
    task: async ([query]): Promise<SearchState | undefined> => {
      if (!query) return this.results.value;
      const mdb = await musicdb;
      return {
        artists: this._first(mdb.searchArtist(query)),
        albums: this._first(mdb.searchAlbum(query)),
        tracks: this._first(mdb.searchTrack(query)),
      };
    },
    args: () => [this.query],
  });
  static styles = [
    container,
    headers,
    smallMuted,
    itemInList,
    trackList,
    statusPage,
    search,
    searchMatch,
    albumArtTransition,
    pageTitle,
  ];
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this.results.run(), { signal });
    },
  );
  private readonly navigation = new ServiceConsumer(
    this,
    navigationContext,
    (navigation, signal) => {
      navigation.on('search-focus', () => this._focusFirstResult(), {
        signal,
      });
    },
  );
  protected updated() {
    // the search bar asked for the focus before these results were there
    if (this.results.value && this.navigation.value?.takeSearchFocus()) {
      this._focusFirstResult();
    }
    void this._markMatches();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.highlight.clear();
  }
  private readonly highlight = new SearchHighlight();
  /** Marks what was searched for, in the names it was searched in. */
  private async _markMatches() {
    const { query } = this;
    const tracks = [
      ...this.renderRoot.querySelectorAll<LitElement>('track-in-list'),
    ];
    await Promise.all(tracks.map(track => track.updateComplete));
    if (!this.isConnected || query !== this.query) return;
    const names = this.renderRoot.querySelectorAll('.artists .artist, .album');
    const titles = tracks.flatMap(
      track => track.shadowRoot?.querySelector('.label') ?? [],
    );
    this.highlight.mark([...names, ...titles], query);
  }
  /** Puts the focus on the first result, as Enter in the search bar asks. */
  private async _focusFirstResult() {
    await this.results.taskComplete.catch(() => undefined);
    await this.updateComplete;
    const first = this.renderRoot.querySelector<LitElement>(
      'app-link, track-in-list',
    );
    if (!first) return;
    this.navigation.value?.takeSearchFocus();
    await first.updateComplete;
    // the link, or the button that is the track's row
    first.shadowRoot?.querySelector<HTMLElement>('a, .activate')?.focus();
  }
  private _first<T>(results: T[]): SearchResults<T> {
    return { list: results.slice(0, MAX), total: results.length };
  }
  private _openTrack = (track: Track) => {
    const { artist } = track.album;
    this.navigation.value?.navigate(trackAlbumPath({ ...track, artist }));
  };
  /** A heading with how many there are, over a card with the results. */
  private _renderSection<T>(
    title: string,
    results: SearchResults<T> | undefined,
    renderRows: (list: T[]) => TemplateResult,
  ) {
    if (!results?.total) return nothing;
    const { list, total } = results;
    const count = total > list.length ? `${list.length} of ${total}` : total;
    return html`
      <section>
        <h3 class="header">
          ${title} <span class="small muted">(${count})</span>
        </h3>
        ${renderRows(list)}
      </section>
    `;
  }
  private _renderArtists = (artists: Artist[]) => html`
    <ol class="track-list artists">
      ${artists.map(
        artist => html`
          <li>
            <app-link
              flex
              text
              href="/letter/${artist.letter.escapedLetter}/artist/${
                artist.escapedName
              }"
            >
              <album-art
                artist="${artistName(artist)}"
                mbid="${artist.mbid}"
              ></album-art>
              <div class="details">
                <span class="artist">${artistName(artist)}</span>
                <span class="small muted"
                  >${countOf(artist.albums.length, 'album')}</span
                >
              </div>
            </app-link>
          </li>
        `,
      )}
    </ol>
  `;
  private _renderAlbums = (albums: Album[]) => html`
    <ol class="track-list">
      ${albums.map(
        album => html`
          <li>
            <app-link
              flex
              text
              href="/letter/${album.artist.letter.escapedLetter}/artist/${
                album.artist.escapedName
              }/album/${album.escapedName}"
            >
              <album-art
                part="album-art"
                artist="${artistName(album.artist)}"
                album="${album.name}"
                mbid="${album.mbid}"
                album-key="${album.key}"
              ></album-art>
              <div class="details">
                <span class="album">${album.name}</span>
                <span class="artist small muted"
                  >${[albumArtistName(album), album.year]
                    .filter(Boolean)
                    .join(' • ')}</span
                >
              </div>
            </app-link>
          </li>
        `,
      )}
    </ol>
  `;
  private _renderTracks = (tracks: Track[]) => html`
    <div class="track-list">
      ${tracks.map((track, index) =>
        renderTrackInList(
          track,
          'search',
          this._openTrack,
          undefined,
          false,
          false,
          index,
        ),
      )}
    </div>
  `;
  private _renderResults({ artists, albums, tracks }: SearchState) {
    if (!artists.total && !albums.total && !tracks.total)
      return html`<div class="status-page">
        <div class="status-icon">${searchIcon}</div>
        <h3 class="status-title">No results found</h3>
        <p class="status-description">Try a different search.</p>
      </div>`;
    return html`<div class="container">
      ${this._renderSection('Artists', artists, this._renderArtists)}
      ${this._renderSection('Albums', albums, this._renderAlbums)}
      ${this._renderSection('Tracks', tracks, this._renderTracks)}
    </div>`;
  }
  render() {
    return html`
      <h2 class="page-title">
        Search
        <span class="page-subtitle">“${this.query}”</span>
      </h2>
      ${this.results.value ? this._renderResults(this.results.value) : nothing}
    `;
  }
}
