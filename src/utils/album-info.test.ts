import { describe, expect, it } from 'vitest';
import type { Album, Track } from '../components/musicdb';
import { albumArtistName, countOf, totalDuration } from './album-info';

describe('album info', () => {
  it('shows an album under its album artist, else its artist', () => {
    const album = (artist: object | undefined) => ({ artist }) as Album;
    expect(albumArtistName(album({ albumArtist: 'Various', name: 'X' }))).toBe(
      'Various',
    );
    expect(albumArtistName(album({ albumArtist: '', name: 'ABBA' }))).toBe(
      'ABBA',
    );
    expect(albumArtistName(album(undefined))).toBe('');
  });

  it('adds up the tracks, counting a missing duration as none', () => {
    const tracks = [{ duration: 1000 }, { duration: 2500 }, {}] as Track[];
    expect(totalDuration(tracks)).toBe(3500);
    expect(totalDuration()).toBe(0);
  });

  it('counts with a plural unless there is one', () => {
    expect(countOf(0, 'track')).toBe('0 tracks');
    expect(countOf(1, 'track')).toBe('1 track');
    expect(countOf(12, 'disc')).toBe('12 discs');
  });
});
