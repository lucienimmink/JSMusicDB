import '@lit-labs/virtualizer';
import { Task } from '@lit/task';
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
  private readonly list = new Task(this, {
    task: async () => {
      const { sortedLetters: letters } = await musicdb;
      const albums = letters.flatMap(letter =>
        letter
          .sortAndReturnArtistsBy('sortName', 'asc')
          .flatMap((artist: Artist): AlbumListItem[] => [
            {
              header: artist.albumArtist || artist.name,
              albums: artist.albums.length,
              id: artist.letter.letter,
            },
            ...artist.albums,
          ]),
      );
      return { letters, albums };
    },
    args: () => [],
  });
  get albums(): AlbumListItem[] {
    return this.list.value?.albums ?? [];
  }
  get letters(): Letter[] {
    return this.list.value?.letters ?? [];
  }
  @state()
  showJumpList: boolean;
  @property()
  activeroute: string;
  @property({ type: Boolean })
  hasVisiblePlayer: boolean;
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
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this.list.run(), { signal });
    },
  );
  constructor() {
    super();
    this.showJumpList = false;
    this.activeroute = '';
    this.hasVisiblePlayer = false;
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
      <album-in-list .album=${album} exportparts="album-art"></album-in-list>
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
