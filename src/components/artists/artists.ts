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
import { handleScroll } from '../../utils/virtual-scroll';
import musicdb from '../musicdb';
import './../app-link/app-link';
import './../artist/artist-in-list';
import type { Artist, Letter } from '../musicdb';

/** A row in the virtual list: a letter header or an artist. */
interface LetterHeader {
  header: string;
  artists: number;
}
type ArtistListItem = Artist | LetterHeader;
const isHeader = (item: ArtistListItem): item is LetterHeader =>
  'header' in item;

@customElement('artists-nav')
export class LetterNav extends LitElement {
  @state()
  showJumpList: boolean;
  @property()
  activeroute: string;
  @property({ type: Boolean })
  hasVisiblePlayer: boolean;

  @state()
  artists: ArtistListItem[];
  @state()
  letters: Letter[];
  @state()
  active = false;
  static get styles() {
    return [container, headers, jumplist, smallMuted, virtualScroll];
  }
  _handleJump = (e: Event, l: string) => {
    e.preventDefault();
    const scroller = this.shadowRoot?.querySelector('lit-virtualizer');
    const index = this.artists.findIndex(
      item => isHeader(item) && item.header === l,
    );
    this.showJumpList = false;
    handleScroll(scroller, index);
  };

  _getArtists = async () => {
    const mdb = await musicdb;
    this.artists = [];
    this.letters = mdb.sortedLetters;
    this.letters.forEach((letter: Letter) => {
      const header: LetterHeader = {
        header: letter.letter,
        artists: letter.artists.length,
      };
      this.artists.push(header);
      letter
        .sortAndReturnArtistsBy('sortName', 'asc')
        .forEach((artist: Artist) => {
          this.artists.push(artist);
        });
    });
  };
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this._getArtists(), { signal });
    },
  );
  constructor() {
    super();
    this.letters = [];
    this.artists = [];
    this.activeroute = '';
    this.showJumpList = false;
    this.hasVisiblePlayer = false;
    this._getArtists();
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

  private _renderArtist(artist: Artist) {
    return html`<li>
      <artist-in-list
        .artist=${artist}
        @click=${this._handleClick}
      ></artist-in-list>
    </li>`;
  }
  private _renderArtists(artist: ArtistListItem) {
    return html`
      ${
        isHeader(artist)
          ? html`
              <li
                class="header"
                @click="${() => {
                  this.showJumpList = true;
                }}"
              >
                ${artist.header}
                <span class="small muted">(${artist.artists})</span>
              </li>
            `
          : this._renderArtist(artist)
      }
    `;
  }

  private _renderList() {
    return html` <lit-virtualizer
      .scrollTarget=${window}
      .items=${this.artists}
      .renderItem=${(artist: ArtistListItem) => this._renderArtists(artist)}
    >
    </lit-virtualizer>`;
  }

  private _handleClick(e: Event) {
    (e.currentTarget as HTMLElement).style.viewTransitionName = 'album-art';
  }

  render() {
    return html`
      ${this._renderJumplist()}
      <div class="container">
        <ol class="virtual-scroll">
          ${this.artists.length > 0 ? this._renderList() : nothing}
        </ol>
      </div>
    `;
  }
}
