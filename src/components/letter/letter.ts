import { LitElement, PropertyValues, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import musicdb from '../../components/musicdb';
import grid from '../../styles/grid';
import panel from '../../styles/panel';
import smallMuted from '../../styles/small-muted';
import { libraryContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import './../artist/artist-in-grid';
import type { Artist } from '../musicdb';

@customElement('artists-in-letter')
export class Letter extends LitElement {
  @property()
  letter: string;
  @state()
  artists: Artist[];

  static get styles() {
    return [smallMuted, panel, grid];
  }
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this.getArtists(), { signal });
    },
  );
  constructor() {
    super();
    this.letter = '';
    this.artists = [];
  }
  async getArtists(l = this.letter) {
    l = decodeURIComponent(l);
    const mdb = await musicdb;
    const activeLetter = mdb.letters[l];
    this.artists =
      activeLetter?.sortAndReturnArtistsBy('sortName', 'asc') || [];
  }
  protected willUpdate(_changedProperties: PropertyValues<this>): void {
    if (_changedProperties.has('letter')) {
      this.getArtists(this.letter);
    }
  }
  _handleClick(e: Event) {
    (e.currentTarget as HTMLElement).style.viewTransitionName = 'album-art';
  }
  private _renderArtist(artist: Artist) {
    return html`
      <artist-in-grid
        .artist=${artist}
        @click=${this._handleClick}
      ></artist-in-grid>
    `;
  }
  render() {
    return html` ${this.artists.map((artist: Artist) =>
      this._renderArtist(artist),
    )}`;
  }
}
