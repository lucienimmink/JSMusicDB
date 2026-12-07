import { Task } from '@lit/task';
import { LitElement, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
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
  private readonly artists = new Task(this, {
    task: async ([letter]) =>
      (await musicdb).letters[
        decodeURIComponent(letter)
      ]?.sortAndReturnArtistsBy('sortName', 'asc') ?? [],
    args: () => [this.letter],
  });

  static get styles() {
    return [smallMuted, panel, grid];
  }
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this.artists.run(), { signal });
    },
  );
  constructor() {
    super();
    this.letter = '';
  }
  private _renderArtist(artist: Artist) {
    return html` <artist-in-grid .artist=${artist}></artist-in-grid> `;
  }
  render() {
    return html` ${(this.artists.value ?? []).map((artist: Artist) =>
      this._renderArtist(artist),
    )}`;
  }
}
