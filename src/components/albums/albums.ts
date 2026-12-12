import '@lit-labs/virtualizer';
import { Task } from '@lit/task';
import { LitElement, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import container from '../../styles/container';
import headers from '../../styles/headers';
import smallMuted from '../../styles/small-muted';
import virtualScroll from '../../styles/virtual-scroll';
import { libraryContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import {
  StickyHeaderController,
  groupEdges,
  handleScroll,
} from '../../utils/virtual-scroll';
import '../app-link/app-link';
import '../album/album-in-list';
import musicdb from '../musicdb';
import '../jump-list/jump-list';
import type { JumpEvent, JumpList } from '../jump-list/jump-list';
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
    return [container, headers, smallMuted, virtualScroll];
  }
  _handleJump = ({ label }: JumpEvent) => {
    const scroller = this.shadowRoot?.querySelector('lit-virtualizer');
    const index = this.albums.findIndex(
      item => isHeader(item) && item.id === label,
    );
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
    this.activeroute = '';
    this.hasVisiblePlayer = false;
  }
  private _openJumpList(current: string | number) {
    this.renderRoot.querySelector<JumpList>('jump-list')?.open(current);
  }
  private _renderJumplist() {
    return html`<jump-list
      .labels=${this.letters.map(({ letter }) => letter)}
      @jump=${this._handleJump}
    ></jump-list>`;
  }
  private _renderStickyHeader() {
    return this.stickyHeader.renderPinned(
      header =>
        html`${header.header}
          <span class="small muted">(${header.albums})</span>`,
      header => this._openJumpList(header.header),
    );
  }
  private _renderAlbum(album: Album, index: number) {
    return html`<li
      class="boxed ${groupEdges(this.albums, index, isHeader)}"
      data-index=${index}
    >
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
              @click=${() => this._openJumpList(album.header)}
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
