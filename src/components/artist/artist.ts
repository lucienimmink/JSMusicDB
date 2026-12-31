import { Task } from '@lit/task';
import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import musicdb from '../../components/musicdb';
import grid from '../../styles/grid';
import pageTitle from '../../styles/page-title';
import { libraryContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import { toPluginArtist } from '../../plugins/convert';
import '../album/album-in-grid';
import '../plugins/plugin-artist-panels';
import '../plugins/plugin-page-actions';
import type { Album } from '../musicdb';
import { artistName } from '../../utils/album-info';

@customElement('albums-in-artist')
export class Artist extends LitElement {
  @property()
  artist = '';
  private readonly albums = new Task(this, {
    task: async ([artist]) => {
      const found = (await musicdb).artists[artist];
      return {
        name: found ? artistName(found) : '',
        albums: found?.albums ?? [],
        // what plugins' buttons get, made once per artist
        subject: found ? toPluginArtist(found) : undefined,
      };
    },
    args: () => [this.artist],
  });
  @state()
  active = false;
  static styles = [
    grid,
    pageTitle,
    css`
      /* plugins' buttons, on a line of their own under the title: on
         phones the header bar has the title, and the page leaves it out */
      plugin-artist-panels {
        flex: 0 0 100%;
        min-width: 0;
      }
      .page-actions {
        display: flex;
        flex: 0 0 100%;
        justify-content: center;
        gap: 0.5rem;
        &:not(:has(plugin-page-actions[has-actions])) {
          display: none;
        }
      }
    `,
  ];
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this.albums.run(), { signal });
    },
  );
  private _renderAlbum(album: Album) {
    return html`
      <album-in-grid .album=${album} exportparts="album-art"></album-in-grid>
    `;
  }

  render() {
    const { name = '', albums = [], subject } = this.albums.value ?? {};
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
      <div class="page-actions">
        <plugin-page-actions
          point="artistActions"
          .subject=${subject}
        ></plugin-page-actions>
      </div>
      ${albums.map((album: Album) => this._renderAlbum(album))}
      <plugin-artist-panels .artist=${subject}></plugin-artist-panels>`;
  }
}
