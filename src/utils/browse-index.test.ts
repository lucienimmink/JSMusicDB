import { describe, expect, it } from 'vitest';
import { browseUrl, buildBrowseIndex } from './browse-index';

const artist = (name: string) => {
  const sortName = name.toUpperCase().replace(/^THE /, '');
  return {
    name,
    sortName,
    escapedName: encodeURIComponent(sortName),
  };
};

const album = (
  name: string,
  by: object,
  year: number,
  ...more: object[]
): any => ({
  name,
  sortName: name.toUpperCase(),
  escapedName: encodeURIComponent(name.toUpperCase()),
  year: String(year),
  artist: by,
  artists: [by, ...more],
  tracks: [],
});

describe('browse index', () => {
  const abba = artist('ABBA');
  const cure = artist('The Cure');
  const various = artist('Various Artists');
  const toto = artist('Toto');
  const voulezVous = album('Voulez-Vous', abba, 1979);
  const arrival = album('Arrival', abba, 1976);
  const hits = album('Hits of the 80s', various, 1990);
  const disintegration = album('Disintegration', cure, 1989);
  const together = album('Together', abba, 1985, cure);
  const index = buildBrowseIndex([
    voulezVous,
    hits,
    disintegration,
    arrival,
    together,
  ]);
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
      'Together',
    ]);
  });

  it('lists an album of several album artists under each of them', () => {
    expect(byName('The Cure')?.albums).toEqual([together, disintegration]);
  });

  it('keeps compilations under their album artist only', () => {
    expect(byName('Various Artists')?.albums).toEqual([hits]);
    expect(byName(toto.name)).toBeUndefined();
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
