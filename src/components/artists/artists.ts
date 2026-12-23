import { html } from 'lit';
import { customElement } from 'lit/decorators.js';
import {
  GroupedList,
  type GroupedListContent,
} from '../grouped-list/grouped-list';
import musicdb from '../musicdb';
import type { Artist } from '../musicdb';
import './../app-link/app-link';
import './../artist/artist-in-list';

/** The Artists view: every artist, by letter. */
@customElement('artists-nav')
export class ArtistsNav extends GroupedList<Artist> {
  protected async load(): Promise<GroupedListContent<Artist>> {
    const { sortedLetters: letters } = await musicdb;
    return {
      labels: letters.map(({ letter }) => letter),
      items: letters.flatMap(letter => [
        {
          header: letter.letter,
          count: letter.artists.length,
          jumpTo: letter.letter,
        },
        ...letter.sortAndReturnArtistsBy('sortName', 'asc'),
      ]),
    };
  }
  protected renderEntry(artist: Artist) {
    return html`<artist-in-list .artist=${artist}></artist-in-list>`;
  }
}
