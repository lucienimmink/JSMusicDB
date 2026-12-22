import { describe, expect, it, vi } from 'vitest';
import type { Track } from '../musicdb';

vi.mock('idb-keyval', () => ({
  get: async () => undefined,
  set: async () => {},
  del: async () => {},
  createStore: () => ({}),
}));

const { listenOf } = await import('./scrobbling');

const track = (extra: object = {}) =>
  ({
    title: 'Bleak',
    credit: 'Opeth',
    duration: 552_000,
    artists: [{ name: 'Opeth', mbid: 'artist-1' }],
    album: { name: 'Blackwater Park', mbid: 'release-1' },
    ...extra,
  }) as unknown as Track;

describe('listenOf', () => {
  it('sends the MusicBrainz IDs of the release and the artists', () => {
    expect(listenOf(track())).toEqual({
      artist: 'Opeth',
      title: 'Bleak',
      album: 'Blackwater Park',
      durationMs: 552_000,
      releaseMbid: 'release-1',
      artistMbids: ['artist-1'],
    });
  });

  it('leaves out the artists unless each one has an ID', () => {
    const listen = listenOf(
      track({
        credit: 'A & B',
        artists: [
          { name: 'A', mbid: 'artist-1' },
          { name: 'B', mbid: '' },
        ],
      }),
    );
    expect(listen.artistMbids).toBeUndefined();
    expect(listen.artist).toBe('A & B');
  });

  it('sends names only when the collection has no IDs', () => {
    const listen = listenOf(
      track({ artists: [{ name: 'Opeth', mbid: '' }], album: { name: 'X' } }),
    );
    expect(listen).not.toHaveProperty('releaseMbid');
    expect(listen).not.toHaveProperty('artistMbids');
  });

  it("sends a dropped file's recording ID", () => {
    const listen = listenOf(track({ local: { recordingMbid: 'rec-1' } }));
    expect(listen.recordingMbid).toBe('rec-1');
  });
});
