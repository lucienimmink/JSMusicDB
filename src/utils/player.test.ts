import { describe, expect, it, vi } from 'vitest';

vi.mock('idb-keyval', () => ({ get: vi.fn(), set: vi.fn() }));
vi.mock('../components/musicdb', () => ({
  default: Promise.resolve({
    artists: {},
    artistsList: () => [],
    getTrackByArtistAndName: () => undefined,
  }),
}));
const lastfm = vi.hoisted(() => ({
  getTopArtists: vi.fn(async () => ({ topartists: { artist: [] } })),
  getSimilairArtists: vi.fn(async () => ({ similarartists: { artist: [] } })),
  getLovedTracks: vi.fn(),
  getTopTracks: vi.fn(),
}));
vi.mock('./lastfm', () => lastfm);

import {
  getNewPlaylistForLovedTracks,
  getNewPlaylistForRadioPref,
  getNewPlaylistForRandomPref,
} from './player';

describe('playlist generators', () => {
  it('keeps radio and random preference playlists apart for continuous play', async () => {
    const request = { max: 0, username: 'listener' };

    await expect(getNewPlaylistForRadioPref(request)).resolves.toMatchObject({
      type: 'radio-pref',
    });
    await expect(getNewPlaylistForRandomPref(request)).resolves.toMatchObject({
      type: 'random-pref',
    });
  });

  it('rejects instead of never settling when Last.fm fails', async () => {
    lastfm.getLovedTracks.mockRejectedValueOnce(new Error('Last.fm is down'));

    await expect(
      getNewPlaylistForLovedTracks({ username: 'listener' }),
    ).rejects.toThrow('Last.fm is down');
  });
});
