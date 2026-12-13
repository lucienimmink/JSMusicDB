import { describe, expect, it, vi } from 'vitest';
import type { MusicDB } from '../musicdb';
import { CollectionMatcher, serviceArt } from './collection-match';

const artist = {
  name: 'Ashes Divide',
  albumArtist: '',
  escapedName: 'ASHES%20DIVIDE',
  mbid: 'artist-mbid',
  letter: { escapedLetter: 'A' },
};
const album = {
  name: 'Keep Telling Myself It’s Alright',
  escapedName: 'KEEP',
  mbid: 'release-mbid',
  artist,
};

// as the collection matches artists: without case
const mdb = {
  getArtistByName: vi.fn((name: string) =>
    name.toLowerCase() === 'ashes divide' ? artist : undefined,
  ),
  getAlbumByArtistAndName: (_artist: unknown, name: string) =>
    name.toLowerCase() === album.name.toLowerCase() ? album : {},
  getTrackByArtistAndName: (_artist: string, title: string) =>
    title === 'Too Late' ? { album } : {},
} as unknown as MusicDB;

describe('CollectionMatcher', () => {
  const matcher = new CollectionMatcher(mdb);

  it('finds an artist written differently, with its own name and id', () => {
    const item = { name: 'ASHES diVIDE', plays: 3 };
    expect(matcher.match('artists', item)).toEqual({
      path: '/letter/A/artist/ASHES%20DIVIDE',
      art: { artist: 'Ashes Divide', mbid: 'artist-mbid' },
    });
  });

  it('gives an album the art of its page', () => {
    const item = {
      name: 'keep telling myself it’s alright',
      artist: 'ASHES diVIDE',
      plays: 2,
    };
    expect(matcher.art('albums', item)).toEqual({
      artist: 'Ashes Divide',
      album: 'Keep Telling Myself It’s Alright',
      mbid: 'release-mbid',
    });
  });

  it("gives a track its album's art and page", () => {
    const item = { name: 'Too Late', artist: 'Ashes Divide', plays: 1 };
    expect(matcher.match('tracks', item)?.path).toBe(
      '/letter/A/artist/ASHES%20DIVIDE/album/KEEP',
    );
    expect(matcher.art('tracks', item).album).toBe(
      'Keep Telling Myself It’s Alright',
    );
  });

  it("uses the service's names for what is not in the collection", () => {
    const item = { name: 'Unknown', mbid: 'lastfm-artist', plays: 1 };
    expect(matcher.match('artists', item)).toBeUndefined();
    expect(matcher.art('artists', item)).toEqual({
      artist: 'Unknown',
      mbid: 'lastfm-artist',
    });
  });

  it('looks each item up once', () => {
    mdb.getArtistByName = vi.fn(() => undefined);
    const fresh = new CollectionMatcher(mdb);
    const item = { name: 'Someone', plays: 1 };
    fresh.match('artists', item);
    fresh.art('artists', item);
    expect(mdb.getArtistByName).toHaveBeenCalledTimes(1);
  });

  it('matches nothing before the collection has loaded', () => {
    const item = { name: 'Ashes Divide', plays: 1 };
    expect(new CollectionMatcher(undefined).art('artists', item)).toEqual(
      serviceArt('artists', item),
    );
  });
});
