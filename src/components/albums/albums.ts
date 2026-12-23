import { html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { artistName } from '../../utils/album-info';
import {
  GroupedList,
  type GroupedListContent,
} from '../grouped-list/grouped-list';
import musicdb from '../musicdb';
import type { Album } from '../musicdb';
import '../album/album-in-list';
import '../app-link/app-link';

/** The Albums view: every album, by artist, the artists by letter. */
@customElement('albums-nav')
export class AlbumsNav extends GroupedList<Album> {
  protected async load(): Promise<GroupedListContent<Album>> {
    const { sortedLetters: letters } = await musicdb;
    return {
      labels: letters.map(({ letter }) => letter),
      items: letters.flatMap(letter =>
        letter.sortAndReturnArtistsBy('sortName', 'asc').flatMap(artist => [
          {
            header: artistName(artist),
            count: artist.albums.length,
            jumpTo: artist.letter.letter,
          },
          ...artist.albums,
        ]),
      ),
    };
  }
  protected renderEntry(album: Album) {
    return html`<album-in-list
      .album=${album}
      exportparts="album-art"
    ></album-in-list>`;
  }
}
