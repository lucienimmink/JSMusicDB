import { describe, expect, it } from 'vitest';
import { browseUrl, buildBrowseIndex } from './browse-index';

const artist = (name: string, albumArtist = '') => {
  const sortName = (albumArtist || name).toUpperCase().replace(/^THE /, '');
  return {
    name,
    albumArtist,
    sortName,
    escapedName: encodeURIComponent(sortName),
  };
};

const album = (name: string, by: object, year: number): any => ({
  name,
  sortName: name.toUpperCase(),
  escapedName: encodeURIComponent(name.toUpperCase()),
  year,
  artist: by,
  tracks: [],
});

describe('browse index', () => {
  const abba = artist('ABBA');
  const cure = artist('The Cure');
  const various = artist('Toto', 'Various Artists');
  const voulezVous = album('Voulez-Vous', abba, 1979);
  const arrival = album('Arrival', abba, 1976);
  const hits = album('Hits of the 80s', various, 1990);
  const disintegration = album('Disintegration', cure, 1989);
  const index = buildBrowseIndex([voulezVous, hits, disintegration, arrival]);
  const byName = (name: string) => index.find(entry => entry.name === name);

  it('lists album artists, sorted by name without leading articles', () => {
    expect(index.map(({ name }) => name)).toEqual([
      'ABBA',
      'The Cure',
      'Various Artists',
    ]);
  });

  it('lists an artist’s albums by year', () => {
    expect(byName('ABBA')?.albums.map(({ name }) => name)).toEqual([
      'Arrival',
      'Voulez-Vous',
    ]);
  });

  it('keeps compilations under their album artist only', () => {
    expect(byName('Various Artists')?.albums).toEqual([hits]);
    expect(byName('Toto')).toBeUndefined();
  });

  it('uses the album artist’s key and letter', () => {
    expect(byName('The Cure')?.key).toBe('CURE');
    expect(byName('The Cure')?.letter).toBe('C');
    expect(byName('Various Artists')?.key).toBe('VARIOUS%20ARTISTS');
  });

  it('builds URLs for a selection', () => {
    expect(browseUrl()).toBe('/browse');
    expect(browseUrl('ABBA')).toBe('/browse/ABBA');
    expect(browseUrl('ABBA', 'ARRIVAL')).toBe('/browse/ABBA/ARRIVAL');
    expect(browseUrl(undefined, 'ARRIVAL')).toBe('/browse');
  });
});
