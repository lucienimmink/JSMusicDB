import {
  musicdbcore,
  trackIdFromV1,
  type SourceCollection,
} from '@addasoft/musicdbcore';
import { describe, expect, it } from 'vitest';
import type { MusicDB, Track } from '../components/musicdb';
import type { LocalTrack } from '../components/musicdb/local';
import type { Playlist } from './player';
import { needsUpgrade, upgradePlaylist } from './playlist-upgrade';

/** Format 1 ids: base64 of a key. */
const oldIds = ['one', 'two', 'gone'].map(title =>
  btoa(`Opeth|Blackwater Park|1|${title}`),
);

const collection = async () => {
  const [one, two] = await Promise.all(oldIds.slice(0, 2).map(trackIdFromV1));
  const source: SourceCollection = {
    version: 2,
    artists: { a: { name: 'Opeth' } },
    albums: {
      b: {
        title: 'Blackwater Park',
        artists: ['a'],
        folder: 'Opeth/Blackwater Park',
        tracks: [
          { id: one!, number: 1, title: 'One', file: '01.flac' },
          { id: two!, number: 2, title: 'Two', file: '02.flac' },
        ],
      },
    },
  };
  const mdb = new musicdbcore();
  mdb.parseSourceJson(source, true);
  return { mdb: mdb as unknown as MusicDB, one: one!, two: two! };
};

/** A track as it was saved in format 1: a copy, with the old id. */
const saved = (id: string, title: string) => ({ id, title }) as Track;

describe('upgrading a playlist saved before format 2', () => {
  it('knows a playlist with format 1 ids', () => {
    expect(needsUpgrade(undefined)).toBe(false);
    expect(
      needsUpgrade({
        name: 'x',
        type: 'album',
        tracks: [saved('0123456789abcdef', 'new'), saved('a', 'fixture')],
      }),
    ).toBe(false);
    expect(
      needsUpgrade({
        name: 'x',
        type: 'album',
        tracks: [saved(oldIds[0]!, 'one')],
      }),
    ).toBe(true);
  });

  it('puts the collection’s tracks in place of the saved ones', async () => {
    const { mdb, one, two } = await collection();
    const playlist: Playlist = {
      name: 'Opeth • Blackwater Park',
      type: 'random',
      tracks: [
        saved(oldIds[0]!, 'One'),
        saved(oldIds[2]!, 'Gone'),
        saved(oldIds[1]!, 'Two'),
      ],
      // it played "Gone", which the collection no longer has
      index: 1,
      shuffledIndices: [2, 1, 0],
      playcounts: { [oldIds[1]!]: 4 },
    };

    const upgraded = await upgradePlaylist(playlist, mdb);

    expect(upgraded.tracks.map(track => track.id)).toEqual([one, two]);
    expect(upgraded.tracks[0]).toBe(mdb.getTrackById(one));
    expect(upgraded.index).toBe(1);
    expect(upgraded.shuffledIndices).toEqual([1, 0]);
    expect(upgraded.playcounts).toEqual({ [two]: 4 });
    expect(needsUpgrade(upgraded)).toBe(false);
  });

  it('finds the match of a dropped file again', async () => {
    const { mdb, one } = await collection();
    const local = {
      id: oldIds[0],
      title: 'One',
      local: { key: 'drop/01.flac', match: saved(oldIds[0]!, 'One') },
    } as unknown as LocalTrack;
    const gone = {
      id: oldIds[2],
      title: 'Gone',
      local: { key: 'drop/03.flac', match: saved(oldIds[2]!, 'Gone') },
    } as unknown as LocalTrack;

    const upgraded = await upgradePlaylist(
      { name: 'Dropped', type: 'dropped', tracks: [local, gone] },
      mdb,
    );
    const [first, second] = upgraded.tracks as LocalTrack[];

    expect(first!.id).toBe(one);
    expect(first!.local.match).toBe(mdb.getTrackById(one));
    expect(second!.id).toBe('local:drop/03.flac');
    expect(second!.local.match).toBeUndefined();
  });
});
