import '@lit-labs/virtualizer';
import { LitElement, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import container from '../../styles/container';
import headers from '../../styles/headers';
import jumplist from '../../styles/jumplist';
import smallMuted from '../../styles/small-muted';
import virtualScroll from '../../styles/virtual-scroll';
import { libraryContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import {
  StickyHeaderController,
  handleScroll,
} from '../../utils/virtual-scroll';
import '../app-link/app-link';
import '../album/album-in-list';
import musicdb from '../musicdb';
import type { Album, Artist, Letter } from '../musicdb';

/** A row in the virtual list: an artist header or one of their albums. */
interface ArtistHeader {
  header: string;
  albums: number;
  id: string;
}
type AlbumListItem = Album | ArtistHeader;
const isHeader = (item: AlbumListItem): item is ArtistHeader =>
  'header' in item;

@customElement('albums-nav')
export class LetterNav extends LitElement {
  albums: AlbumListItem[];
  @state()
  showJumpList: boolean;
  @property()
  activeroute: string;
  @property({ type: Boolean })
  hasVisiblePlayer: boolean;
  @state()
  letters: Letter[];
  private readonly stickyHeader = new StickyHeaderController(
    this,
    () => this.albums,
    isHeader,
  );
  static get styles() {
    return [container, headers, jumplist, smallMuted, virtualScroll];
  }
  _handleJump = (e: Event, l: string) => {
    e.preventDefault();
    const scroller = this.shadowRoot?.querySelector('lit-virtualizer');
    const index = this.albums.findIndex(
      item => isHeader(item) && item.id === l,
    );
    this.showJumpList = false;
    handleScroll(scroller, index);
  };
  _getAlbums = async () => {
    const mdb = await musicdb;
    this.albums = [];
    this.letters = mdb.sortedLetters;
    this.letters.forEach((letter: Letter) => {
      letter
        .sortAndReturnArtistsBy('sortName', 'asc')
        .forEach((artist: Artist) => {
          const header: ArtistHeader = {
            header: artist.albumArtist || artist.name,
            albums: artist.albums.length,
            id: artist.letter.letter,
          };
          this.albums.push(header);
          artist.albums.forEach((album: Album) => {
            this.albums.push(album);
          });
        });
    });
  };
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this._getAlbums(), { signal });
    },
  );
  constructor() {
    super();
    this.letters = [];
    this.albums = [];
    this.showJumpList = false;
    this.activeroute = '';
    this.hasVisiblePlayer = false;
    this._getAlbums();
  }
  private _renderJumplist() {
    return html`<ul
      class="jumplist ${this.showJumpList ? 'show ' : ''} ${
        this.hasVisiblePlayer ? 'player' : ''
      }"
    >
      ${this.letters.map(
        (letter: Letter) => html`
          <li>
            <a
              href="#"
              @click="${(e: Event) => {
                this._handleJump(e, letter.letter);
              }}"
              >${letter.letter}</a
            >
          </li>
        `,
      )}
    </ul>`;
  }
  private _renderStickyHeader() {
    return this.stickyHeader.renderPinned(
      header =>
        html`${header.header}
          <span class="small muted">(${header.albums})</span>`,
      () => {
        this.showJumpList = true;
      },
    );
  }
  private _renderAlbum(album: Album, index: number) {
    return html`<li data-index=${index}>
      <album-in-list
        @click=${this._handleClick}
        .album=${album}
      ></album-in-list>
    </li>`;
  }
  private _renderAlbumListItem(album: AlbumListItem, index: number) {
    return html`${
      isHeader(album)
        ? html`
            <li
              class="header"
              data-index=${index}
              @click="${() => {
                this.showJumpList = true;
              }}"
            >
              ${album.header}
              <span class="small muted">(${album.albums})</span>
            </li>
          `
        : this._renderAlbum(album, index)
    }`;
  }
  private _renderList() {
    return html`<lit-virtualizer
      .scrollTarget=${window}
      .items=${this.albums}
      .renderItem=${(album: AlbumListItem, index: number) =>
        this._renderAlbumListItem(album, index)}
      @visibilityChanged=${this.stickyHeader.update}
      @rangeChanged=${this.stickyHeader.update}
    >
    </lit-virtualizer>`;
  }

  private _handleClick(e: any) {
    const { target } = e;
    target.style.viewTransitionName = 'album-art';
  }

  render() {
    return html` ${this._renderJumplist()}
      <div class="container">
        <ol class="virtual-scroll">
          ${this.albums.length > 0 ? this._renderStickyHeader() : nothing}
          ${this.albums.length > 0 ? this._renderList() : nothing}
        </ol>
      </div>`;
  }
}
