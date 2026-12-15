// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { LocalTrack } from '../../components/musicdb/local';
import { DropAlbums } from './build';
import { collection, dropped } from './test-helpers';
import { leftBehind, metadataOf, planReplacement, planUpload } from './upload';

const caps = {
  acceptedTypes: ['mp3', 'flac', 'm4a', 'ogg'] as (
    'mp3' | 'flac' | 'm4a' | 'ogg'
  )[],
  cueSheets: true,
  maxFileSize: 1000,
};

const withFile = (track: LocalTrack, bytes = 10) => {
  track.local.file = new File([new Uint8Array(bytes)], track.local.path);
  return track;
};

const album = (albums = new DropAlbums()) =>
  [1, 2].map(number =>
    withFile(
      dropped(
        `Blackwater Park/0${number}.flac`,
        {
          title: `Track ${number}`,
          artist: 'Opeth',
          album: 'Blackwater Park',
          number,
          year: 2001,
        },
        albums,
      ),
    ),
  );

describe('metadataOf', () => {
  it('gives the details the server writes as tags', () => {
    const [first, second] = album();
    expect(metadataOf(first, [first, second])).toMatchObject({
      title: 'Track 1',
      artist: 'Opeth',
      albumArtist: 'Opeth',
      album: 'Blackwater Park',
      year: '2001',
      track: 1,
    });
  });

  it('gives only the album, for a file of a cue sheet', () => {
    const [first] = album();
    const metadata = metadataOf(first, [first], true);
    expect(metadata.album).toBe('Blackwater Park');
    expect(metadata.title).toBeUndefined();
    expect(metadata.track).toBeUndefined();
  });
});

describe('planUpload', () => {
  it('plans each dropped file the collection does not have', () => {
    const tracks = album();
    const plan = planUpload(tracks, caps);
    expect(plan.items.map(item => item.request.relativePath)).toEqual([
      'Blackwater Park/01.flac',
      'Blackwater Park/02.flac',
    ]);
    expect(plan.items[0].request).toMatchObject({
      kind: 'audio',
      size: 10,
      metadata: { title: 'Track 1' },
      sources: { title: 'tag' },
    });
    expect(plan.blocked).toEqual([]);
  });

  it('leaves out tracks that matched, or were uploaded', () => {
    const tracks = album();
    tracks[0].local.match = tracks[1];
    tracks[1].local.uploaded = true;
    expect(planUpload(tracks, caps).items).toEqual([]);
  });

  it('uploads tracks the collection has too, when asked', () => {
    const tracks = album();
    tracks[0].local.match = tracks[1];
    const plan = planUpload(tracks, caps);
    expect(plan.items.map(item => item.request.relativePath)).toEqual([
      'Blackwater Park/02.flac',
    ]);
    expect(plan.inCollection).toEqual([tracks[0]]);
    const all = planUpload(tracks, caps, { includeCollection: true });
    expect(all.items).toHaveLength(2);
    expect(all.blocked).toEqual([]);
  });

  it('says why a file cannot be uploaded', () => {
    const big = withFile(dropped('a.flac', { title: 'Big' }), 2000);
    const wav = withFile(dropped('b.wav', { title: 'Wave' }));
    const plan = planUpload([big, wav], caps);
    expect(plan.items).toEqual([]);
    expect(plan.blocked).toEqual([
      { reason: 'Larger than your server takes.', tracks: [big] },
      { reason: 'Your server does not take .wav files.', tracks: [wav] },
    ]);
  });

  it('sends a cue sheet once, with its file, and only when the server keeps them', () => {
    const albums = new DropAlbums();
    const sheet = new File(['FILE "album.flac" WAVE'], 'album.cue');
    const tracks = [1, 2].map(number => {
      const track = withFile(
        dropped(
          'Live/album.flac',
          { title: `Song ${number}`, album: 'Live' },
          albums,
        ),
      );
      track.local.cue = { path: 'Live/album.cue', file: sheet };
      return track;
    });
    const plan = planUpload(tracks, caps);
    expect(plan.items.map(item => item.request.kind)).toEqual(['audio', 'cue']);
    expect(plan.items[0].tracks).toEqual(tracks);
    expect(plan.items[0].request.metadata?.title).toBeUndefined();
    expect(planUpload(tracks, { ...caps, cueSheets: false }).blocked).toEqual([
      {
        reason: 'Your server cannot keep albums with a cue sheet yet.',
        tracks,
      },
    ]);
  });

  it('does not upload a file of which a track is in the collection', () => {
    const albums = new DropAlbums();
    const [first, second] = [1, 2].map(number =>
      withFile(dropped('Live/album.flac', { title: `Song ${number}` }, albums)),
    );
    first.local.match = second;
    expect(planUpload([first, second], caps).blocked[0].reason).toBe(
      'Part of this file is in your collection already.',
    );
    // asked for, the whole file goes
    const plan = planUpload([first, second], caps, {
      includeCollection: true,
    });
    expect(plan.items[0].tracks).toEqual([first, second]);
  });

  it('adds the folder art once', () => {
    const tracks = album();
    const cover = new File([new Uint8Array(5)], 'cover.jpg');
    for (const track of tracks) {
      track.local.art = { file: cover } as LocalTrack['local']['art'];
    }
    const art = planUpload(tracks, caps).items.filter(
      item => item.request.kind === 'art',
    );
    expect(art.map(item => item.request.relativePath)).toEqual([
      'Blackwater Park/cover.jpg',
    ]);
  });
});

describe('planReplacement', () => {
  const library = collection([
    {
      artist: 'Opeth',
      name: 'Blackwater Park',
      tracks: [
        { title: 'The Leper Affinity', number: 1, seconds: 623 },
        { title: 'Bleak', number: 2, seconds: 556 },
      ],
    },
  ]);
  const inCollection = Object.values(library.tracks);

  it('puts the dropped file in place of its copy, with the collection details', () => {
    const track = withFile(dropped('rip/1.flac', { title: 'leper affinity' }));
    track.local.match = inCollection[0];
    const plan = planReplacement([track], caps);
    expect(plan.items[0].request).toMatchObject({
      relativePath: 'rip/1.flac',
      replaces: 'Opeth/Blackwater Park/1.mp3',
      metadata: { title: 'The Leper Affinity', album: 'Blackwater Park' },
      sources: { title: 'collection' },
    });
  });

  it('does not replace with a track of a cue sheet', () => {
    const track = withFile(dropped('rip/album.flac', { title: 'Bleak' }));
    track.local.match = inCollection[1];
    track.segment = { start: 10 };
    expect(planReplacement([track], caps).blocked[0].reason).toBe(
      'A track of a cue sheet cannot replace a file.',
    );
  });

  it('lists the album tracks that keep their old file', () => {
    const track = withFile(dropped('rip/1.flac', { title: 'Leper' }));
    track.local.match = inCollection[0];
    expect(leftBehind([track])).toEqual([inCollection[1]]);
  });
});
