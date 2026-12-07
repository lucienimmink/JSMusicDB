import { Task } from '@lit/task';
import { LitElement, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import musicdb from '../../components/musicdb';
import grid from '../../styles/grid';
import { libraryContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import '../album/album-in-grid';
import type { Album } from '../musicdb';

@customElement('albums-in-artist')
export class Artist extends LitElement {
  @property()
  artist: string;
  private readonly albums = new Task(this, {
    task: async ([artist]) =>
      (await musicdb).artists[artist]?.sortAndReturnAlbumsBy('year', 'asc') ??
      [],
    args: () => [this.artist],
  });
  @state()
  active = false;
  static get styles() {
    return [grid];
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
    return html` ${(this.albums.value ?? []).map((album: Album) =>
      this._renderAlbum(album),
    )}`;
  }
}
