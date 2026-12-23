import { html } from 'lit';
import { customElement } from 'lit/decorators.js';
import {
  GroupedList,
  type GroupedListContent,
} from '../grouped-list/grouped-list';
import musicdb from '../musicdb';
import type { Album } from '../musicdb';
import '../album/album-in-list';
import '../app-link/app-link';

/** The Albums view by year: the albums of each year, the newest year first. */
@customElement('years-nav')
export class YearsNav extends GroupedList<Album> {
  protected jumpListLabel = 'Jump to year';
  protected jumpSize = '5rem';

  protected async load(): Promise<GroupedListContent<Album>> {
    const mdb = await musicdb;
    const years = Object.keys(mdb.years)
      .filter(year => year !== '0')
      .sort((a, b) => Number(b) - Number(a))
      .map(year => mdb.years[year]);
    return {
      labels: years.map(({ year }) => year),
      items: years.flatMap(({ year, albums = [] }) => [
        { header: year, count: albums.length, jumpTo: year },
        ...albums,
      ]),
    };
  }
  protected renderEntry(album: Album) {
    return html`<album-in-list
      .album=${album}
      exportparts="album-art"
    ></album-in-list>`;
  }
}
