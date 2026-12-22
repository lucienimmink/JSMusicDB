import { Task } from '@lit/task';
import { LitElement, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import container from '../../styles/container';
import headers from '../../styles/headers';
import pageTitle from '../../styles/page-title';
import search from '../../styles/search';
import smallMuted from '../../styles/small-muted';
import warn from '../../styles/warn';
import { libraryContext, navigationContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import musicdb from '../musicdb';
import './../app-link/app-link';
import albumArtTransition from '../../styles/album-art-transition';
import type { Album, Artist, Track } from '../musicdb';
import { formatClock } from '../../utils/time';
import { formatFileType } from '../../utils/file-type';
import { artistName } from '../../utils/album-info';

const MAX = 100;

interface SearchResults<T> {
  list: T[];
  overflow: boolean;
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
      const [artists, albums, tracks] = await Promise.all([
        mdb.searchArtist(query),
        mdb.searchAlbum(query),
        mdb.searchTrack(query),
      ]);
      return {
        artists: this._spliceList(artists, MAX),
        albums: this._spliceList(albums, MAX),
        tracks: this._spliceList(tracks, MAX),
      };
    },
    args: () => [this.query],
  });
  get artists() {
    return this.results.value?.artists;
  }
  get albums() {
    return this.results.value?.albums;
  }
  get tracks() {
    return this.results.value?.tracks;
  }

  static styles = [
    container,
    headers,
    smallMuted,
    warn,
    search,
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
  }
  /** Puts the focus on the first result, as Enter in the search bar asks. */
  private async _focusFirstResult() {
    await this.results.taskComplete.catch(() => undefined);
    await this.updateComplete;
    const first =
      this.renderRoot.querySelector<HTMLElement>('app-link, li.track');
    if (!first) return;
    this.navigation.value?.takeSearchFocus();
    const target =
      first.localName === 'app-link'
        ? first.shadowRoot?.querySelector<HTMLElement>('a')
        : first;
    target?.focus();
  }
  _spliceList<T>(results: T[], count: number): SearchResults<T> {
    let ret = false;
    let view = results;
    if (results.length > count) {
      view = results.splice(0, count);
      ret = true;
    }
    return {
      list: view,
      overflow: ret,
    };
  }
  _handleTrackClick(e: Event, track: Track) {
    e.preventDefault();
    const path = `/letter/${track.album.artist.letter.escapedLetter}/artist/${track.album.artist.escapedName}/album/${track.album.escapedName}`;
    this.navigation.value?.navigate(path);
  }
  private _renderOverflow() {
    return html`
      <div class="warn">
        Your search yielded over <strong>${MAX}</strong> results. Only the first
        ${MAX} are shown. Please try to refine your search query
      </div>
    `;
  }
  private _renderArtists() {
    return html`
      <div class="container">
        ${this.artists?.overflow ? this._renderOverflow() : nothing}
        <ol>
          <li class="header">
            Artists
            <span class="small muted">(${this.artists?.list.length})</span>
          </li>
          ${this.artists?.list.map(
            (artist: Artist) => html`
              <li>
                <app-link
                  flex
                  text
                  href="/letter/${
                    artist.letter.escapedLetter
                  }/artist/${artist.escapedName}"
                >
                  <album-art
                    artist="${artistName(artist)}"
                    mbid="${artist.mbid}"
                  ></album-art>
                  <div class="details">
                    <span class="artist">${artistName(artist)}</span>
                    <span class="small muted"
                      >Albums: ${artist.albums.length}</span
                    >
                  </div>
                </app-link>
              </li>
            `,
          )}
        </ol>
      </div>
    `;
  }
  private _renderAlbums() {
    return html`
      <div class="container">
        ${this.albums?.overflow ? this._renderOverflow() : nothing}
        <ol>
          <li class="header">
            Albums
            <span class="small muted">(${this.albums?.list.length})</span>
          </li>
          ${this.albums?.list.map(
            (album: Album) => html`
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
                    ${
                      album.year
                        ? html`
                            <span class="small muted">Year: ${album.year}</span>
                          `
                        : nothing
                    }
                  </div>
                </app-link>
              </li>
            `,
          )}
        </ol>
      </div>
    `;
  }
  private _renderTracks() {
    return html`
      <div class="container">
        ${this.tracks?.overflow ? this._renderOverflow() : nothing}
        <ol>
          <li class="header">
            Tracks
            <span class="small muted">(${this.tracks?.list.length})</span>
          </li>
          ${this.tracks?.list.map(
            (track: Track) => html`
              <li
                class="track"
                tabindex="0"
                role="link"
                @click=${(e: Event) => this._handleTrackClick(e, track)}
                @keydown=${(e: KeyboardEvent) => {
                  if (e.key === 'Enter') this._handleTrackClick(e, track);
                }}
              >
                <span class="title">
                  ${track.title} <br />
                  <span class="small muted"
                    >${track.credit} &bull; ${track.album.name}</span
                  >
                </span>
                <span class="time"
                  >${formatClock(track.duration)} <br />
                  ${
                    track.position > 0 && (track.isPlaying || track.isPaused)
                      ? html`
                          <span class="small muted"
                            >${formatClock(track.position, track.duration)}</span
                          >
                        `
                      : html`
                          <span class="small muted"
                            >${formatFileType(track.type)}</span
                          >
                        `
                  }
                </span>
              </li>
            `,
          )}
        </ol>
      </div>
    `;
  }
  render() {
    return html`
      <h2 class="page-title">
        Search
        <span class="page-subtitle">“${this.query}”</span>
      </h2>
      ${this.artists?.list.length ? this._renderArtists() : nothing}
      ${this.albums?.list.length ? this._renderAlbums() : nothing}
      ${this.tracks?.list.length ? this._renderTracks() : nothing}
    `;
  }
}
