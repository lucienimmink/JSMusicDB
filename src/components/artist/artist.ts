import { Task } from '@lit/task';
import { LitElement, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import musicdb from '../../components/musicdb';
import grid from '../../styles/grid';
import pageTitle from '../../styles/page-title';
import { libraryContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import '../album/album-in-grid';
import type { Album } from '../musicdb';

@customElement('albums-in-artist')
export class Artist extends LitElement {
  @property()
  artist: string;
  private readonly albums = new Task(this, {
    task: async ([artist]) => {
      const found = (await musicdb).artists[artist];
      return {
        name: found ? found.albumArtist || found.name : '',
        albums: found?.sortAndReturnAlbumsBy('year', 'asc') ?? [],
      };
    },
    args: () => [this.artist],
  });
  @state()
  active = false;
  static get styles() {
    return [grid, pageTitle];
  }
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this.albums.run(), { signal });
    },
  );
  constructor() {
    super();
    this.artist = '';
  }
  private _renderAlbum(album: Album) {
    return html`
      <album-in-grid .album=${album} exportparts="album-art"></album-in-grid>
    `;
  }

  render() {
    const { name = '', albums = [] } = this.albums.value ?? {};
    return html`${
      name
        ? html`<h2 class="page-title">
            ${name}
            <span class="page-subtitle"
              >${albums.length}
              ${albums.length === 1 ? 'album' : 'albums'}</span
            >
          </h2>`
        : ''
    }
    ${albums.map((album: Album) => this._renderAlbum(album))}`;
  }
}
