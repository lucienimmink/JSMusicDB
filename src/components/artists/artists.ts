import '@lit-labs/virtualizer';
import { Task } from '@lit/task';
import { LitElement, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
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
import musicdb from '../musicdb';
import '../jump-list/jump-list';
import type { JumpEvent, JumpList } from '../jump-list/jump-list';
import './../app-link/app-link';
import './../artist/artist-in-list';
import type { Artist, Letter } from '../musicdb';

interface LetterHeader {
  header: string;
  artists: number;
}
type ArtistListItem = Artist | LetterHeader;
const isHeader = (item: ArtistListItem): item is LetterHeader =>
  'header' in item;

@customElement('artists-nav')
export class LetterNav extends LitElement {
  @property()
  activeroute: string;
  @property({ type: Boolean })
  hasVisiblePlayer: boolean;

  private readonly list = new Task(this, {
    task: async () => {
      const { sortedLetters: letters } = await musicdb;
      const artists = letters.flatMap((letter): ArtistListItem[] => [
        { header: letter.letter, artists: letter.artists.length },
        ...letter.sortAndReturnArtistsBy('sortName', 'asc'),
      ]);
      return { letters, artists };
    },
    args: () => [],
  });
  get artists(): ArtistListItem[] {
    return this.list.value?.artists ?? [];
  }
  get letters(): Letter[] {
    return this.list.value?.letters ?? [];
  }
  @state()
  active = false;
  private readonly stickyHeader = new StickyHeaderController(
    this,
    () => this.artists,
    isHeader,
  );
  static get styles() {
    return [container, headers, smallMuted, virtualScroll];
  }
  _handleJump = ({ label }: JumpEvent) => {
    const scroller = this.shadowRoot?.querySelector('lit-virtualizer');
    const index = this.artists.findIndex(
      item => isHeader(item) && item.header === label,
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
          <span class="small muted">(${header.artists})</span>`,
      header => this._openJumpList(header.header),
    );
  }

  private _renderArtist(artist: Artist, index: number) {
    return html`<li
      class="boxed ${groupEdges(this.artists, index, isHeader)}"
      data-index=${index}
    >
      <artist-in-list .artist=${artist}></artist-in-list>
    </li>`;
  }
  private _renderArtists(artist: ArtistListItem, index: number) {
    return html`
      ${
        isHeader(artist)
          ? html`
              <li
                class="header"
                data-index=${index}
                @click=${() => this._openJumpList(artist.header)}
              >
                ${artist.header}
                <span class="small muted">(${artist.artists})</span>
              </li>
            `
          : this._renderArtist(artist, index)
      }
    `;
  }

  private _renderList() {
    return html` <lit-virtualizer
      .scrollTarget=${window}
      .items=${this.artists}
      .renderItem=${(artist: ArtistListItem, index: number) =>
        this._renderArtists(artist, index)}
      @visibilityChanged=${this.stickyHeader.update}
      @rangeChanged=${this.stickyHeader.update}
    >
    </lit-virtualizer>`;
  }

  render() {
    return html`
      ${this._renderJumplist()}
      <div class="container">
        <ol class="virtual-scroll">
          ${this.artists.length > 0 ? this._renderStickyHeader() : nothing}
          ${this.artists.length > 0 ? this._renderList() : nothing}
        </ol>
      </div>
    `;
  }
}
