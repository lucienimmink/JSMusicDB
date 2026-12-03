import { LitElement, PropertyValueMap, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import musicdb from '../../components/musicdb';
import grid from '../../styles/grid';
import panel from '../../styles/panel';
import smallMuted from '../../styles/small-muted';
import { libraryContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import './../artist/artist-in-grid';

@customElement('artists-in-letter')
export class Letter extends LitElement {
  @property()
  letter: string;
  @state()
  artists: Array<any>;

  static get styles() {
    return [smallMuted, panel, grid];
  }
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this.getArtists(null), { signal });
    },
  );
  constructor() {
    super();
    this.letter = '';
    this.artists = [];
  }
  // @ts-ignore
  async getArtists(event: any, l = this.letter) {
    l = decodeURIComponent(l);
    const mdb: any = await musicdb;
    const activeLetter: any = mdb.letters[l];
    this.artists =
      activeLetter?.sortAndReturnArtistsBy('sortName', 'asc') || [];
  }
  protected willUpdate(
    _changedProperties: PropertyValueMap<any> | Map<PropertyKey, unknown>,
  ): void {
    if (_changedProperties.has('letter')) {
      this.getArtists(null, this.letter);
    }
  }
  _handleClick(e: any) {
    const { target } = e;
    target.style.viewTransitionName = 'album-art';
  }
  private _renderArtist(artist: any) {
    return html`
      <artist-in-grid
        .artist=${artist}
        @click=${this._handleClick}
      ></artist-in-grid>
    `;
  }
  render() {
    return html` ${this.artists.map((artist: any) =>
      this._renderArtist(artist),
    )}`;
  }
}
