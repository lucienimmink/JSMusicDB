import { LitElement, PropertyValues, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import container from '../../styles/container';
import headers from '../../styles/headers';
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

const MAX = 100;

interface SearchResults<T> {
  list: T[];
  /** More results exist than are shown. */
  overflow: boolean;
}

@customElement('search-nav')
export class SearchNav extends LitElement {
  private _query: string;

  @property()
  activeroute: string;

  set query(value: string) {
    const oldValue = this._query;
    this._query = decodeURIComponent(value);
    this.requestUpdate('query', oldValue);
  }
  @property()
  get query() {
    return this._query;
  }
  @state()
  artists?: SearchResults<Artist>;
  @state()
  albums?: SearchResults<Album>;
  @state()
  tracks?: SearchResults<Track>;

  static get styles() {
    return [container, headers, smallMuted, warn, search, albumArtTransition];
  }
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this._doSearch(), { signal });
    },
  );
  private readonly navigation = new ServiceConsumer(this, navigationContext);
  constructor() {
    super();
    this.activeroute = '';
    this._query = '';
    this._doSearch();
  }
  protected willUpdate(_changedProperties: PropertyValues<this>): void {
    if (_changedProperties.has('query')) {
      this._doSearch();
    }
  }
  async _doSearch() {
    const mdb = await musicdb;
    if (this.query) {
      this.artists = this._spliceList(mdb.searchArtist(this.query), MAX);
      this.albums = this._spliceList(mdb.searchAlbum(this.query), MAX);
      this.tracks = this._spliceList(mdb.searchTrack(this.query), MAX);
    }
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
    window.history.pushState({ path }, '', path);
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
                    artist="${artist.albumArtist || artist.name}"
                    mbid="${artist.mbid}"
                  ></album-art>
                  <div class="details">
                    <span class="artist"
                      >${artist.albumArtist || artist.name}</span
                    >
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
                    artist="${album.artist.albumArtist || album.artist.name}"
                    album="${album.name}"
                    mbid="${album.mbid}"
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
                @click=${(e: Event) => this._handleTrackClick(e, track)}
              >
                <span class="title">
                  ${track.title} <br />
                  <span class="small muted"
                    >${track.trackArtist} &bull; ${track.album.name}</span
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
                      : html` <span class="small muted">${track.type}</span> `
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
      ${this.artists?.list.length ? this._renderArtists() : nothing}
      ${this.albums?.list.length ? this._renderAlbums() : nothing}
      ${this.tracks?.list.length ? this._renderTracks() : nothing}
    `;
  }
}
