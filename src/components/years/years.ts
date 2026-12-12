import '@lit-labs/virtualizer';
import { Task } from '@lit/task';
import { html, LitElement, nothing } from 'lit';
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
import type { Album, Year } from '../musicdb';

interface YearHeader {
  header: number;
  albums: number;
}
type YearListItem = Album | YearHeader;
const isHeader = (item: YearListItem): item is YearHeader => 'header' in item;

@customElement('years-nav')
export class LetterNav extends LitElement {
  private readonly list = new Task(this, {
    task: async () => {
      const mdb = await musicdb;
      const years = Object.keys(mdb.years)
        .filter(year => year !== '0')
        .sort((a, b) => Number(b) - Number(a))
        .map(year => mdb.years[year]);
      const albums = years.flatMap((year): YearListItem[] => [
        { header: year.year, albums: year.albums?.length ?? 0 },
        ...(year.albums ?? []),
      ]);
      return { years, albums };
    },
    args: () => [],
  });
  get years(): Year[] {
    return this.list.value?.years ?? [];
  }
  get albums(): YearListItem[] {
    return this.list.value?.albums ?? [];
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
    return [headers, container, smallMuted, virtualScroll];
  }
  _handleJump = ({ label }: JumpEvent) => {
    const scroller = this.shadowRoot?.querySelector('lit-virtualizer');
    const index = this.albums.findIndex(
      item => isHeader(item) && item.header === Number(label),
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
      style="--jump-size: 5rem"
      label="Jump to year"
      .labels=${this.years.map(({ year }) => year)}
      @jump=${this._handleJump}
    ></jump-list>`;
  }
  private _renderList() {
    return html`<lit-virtualizer
      .scrollTarget=${window}
      .items=${this.albums}
      .renderItem=${(album: YearListItem, index: number) => html`
        ${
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
            : html` ${album ? this._renderAlbum(album, index) : nothing}`
        }
      `}
      @visibilityChanged=${this.stickyHeader.update}
      @rangeChanged=${this.stickyHeader.update}
    >
    </lit-virtualizer>`;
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
    return html`
      <li
        class="boxed ${groupEdges(this.albums, index, isHeader)}"
        data-index=${index}
      >
        <album-in-list .album=${album} exportparts="album-art"></album-in-list>
      </li>
    `;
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
