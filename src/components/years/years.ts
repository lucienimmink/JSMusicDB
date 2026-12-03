import '@lit-labs/virtualizer';
import { html, LitElement, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import container from '../../styles/container';
import headers from '../../styles/headers';
import jumplist from '../../styles/jumplist';
import smallMuted from '../../styles/small-muted';
import virtualScroll from '../../styles/virtual-scroll';
import years from '../../styles/years';
import { libraryContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import {
  StickyHeaderController,
  handleScroll,
} from '../../utils/virtual-scroll';
import '../app-link/app-link';
import '../album/album-in-list';
import musicdb from '../musicdb';
import type { Album, Year } from '../musicdb';

/** A row in the virtual list: a year header or one of its albums. */
interface YearHeader {
  header: number;
  albums: number;
}
type YearListItem = Album | YearHeader;
const isHeader = (item: YearListItem): item is YearHeader => 'header' in item;

@customElement('years-nav')
export class LetterNav extends LitElement {
  years: Year[];
  albums: YearListItem[];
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
    return [headers, container, jumplist, smallMuted, virtualScroll, years];
  }
  _handleJump = (e: Event, y: number) => {
    e.preventDefault();
    const scroller = this.shadowRoot?.querySelector('lit-virtualizer');
    const index = this.albums.findIndex(
      item => isHeader(item) && item.header === y,
    );
    this.showJumpList = false;
    handleScroll(scroller, index);
  };
  _getAlbums = () => {
    musicdb.then(mdb => {
      this.years = [];
      this.albums = [];
      const sortedYears = Object.keys(mdb.years)
        .filter((year: string) => year !== '0')
        .sort((a: string, b: string) => {
          return parseInt(a, 10) < parseInt(b, 10) ? 1 : -1;
        });
      sortedYears.forEach((year: string) => {
        const mdbYear = mdb.years[year];
        this.years.push(mdbYear);
        const header: YearHeader = {
          header: mdbYear.year,
          albums: mdbYear.albums?.length ?? 0,
        };
        this.albums.push(header);
        mdbYear.albums?.forEach((album: Album) => {
          this.albums.push(album);
        });
      });
      this.requestUpdate();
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
    this.years = [];
    this.albums = [];
    this.activeroute = '';
    this.showJumpList = false;
    this.hasVisiblePlayer = false;
    this._getAlbums();
  }
  private _renderJumplist() {
    return html`<ul
      class="jumplist ${this.showJumpList ? 'show ' : ''} ${
        this.hasVisiblePlayer ? 'player' : ''
      }"
    >
      ${this.years.map(
        (year: Year) => html`
          <li>
            <a
              href="#"
              @click="${(e: Event) => {
                this._handleJump(e, year.year);
              }}"
              >${year.year}</a
            >
          </li>
        `,
      )}
    </ul>`;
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
                  @click="${() => (this.showJumpList = true)}"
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
      () => {
        this.showJumpList = true;
      },
    );
  }
  private _renderAlbum(album: Album, index: number) {
    return html`
      <li data-index=${index}>
        <album-in-list
          @click=${this._handleClick}
          .album=${album}
        ></album-in-list>
      </li>
    `;
  }

  private _handleClick(e: Event) {
    (e.currentTarget as HTMLElement).style.viewTransitionName = 'album-art';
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
