// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { DropAlbums } from './build';
import { measure as measureAudio, type Measurement } from './loudness';
import { addReplayGain } from './replaygain';
import { dropped } from './test-helpers';
import type { UploadItem } from './upload';

/** A file that measures as a 997 Hz sine of this amplitude, for 3 seconds. */
const loudnessOf = new WeakMap<Blob, number>();
const fakeMeasure = vi.fn(async (file: Blob): Promise<Measurement> => {
  const amplitude = loudnessOf.get(file) ?? 0;
  const wave = Float32Array.from(
    { length: 3 * 48000 },
    (_, index) => amplitude * Math.sin((2 * Math.PI * 997 * index) / 48000),
  );
  return measureAudio([wave, wave], 48000);
});

const item = (
  path: string,
  amplitude: number,
  albums: DropAlbums,
  metadata: UploadItem['request']['metadata'] = {},
): UploadItem => {
  const track = dropped(
    path,
    { title: path, album: 'Album', duration: 3 },
    albums,
  );
  const file = new File(['x'], path);
  loudnessOf.set(file, amplitude);
  return {
    request: {
      relativePath: path,
      kind: 'audio',
      size: 1,
      metadata,
      sources: {},
    },
    file: async () => file,
    tracks: [track],
    album: track.album,
  };
};

describe('addReplayGain', () => {
  it('adds each track its gain and peak, and the album one for all tracks', async () => {
    const albums = new DropAlbums();
    // -20 LUFS and -14 LUFS
    const quiet = item('a/1.flac', 0.1, albums);
    const loud = item('a/2.flac', 0.2, albums);
    await addReplayGain([quiet, loud], { measure: fakeMeasure });
    expect(quiet.request.metadata).toMatchObject({
      trackGain: 2,
      trackPeak: expect.closeTo(0.1, 3),
    });
    expect(loud.request.metadata?.trackGain).toBeCloseTo(-4.02, 1);
    // the album: both tracks' blocks together, its peak the loudest
    expect(quiet.request.metadata?.albumGain).toBe(
      loud.request.metadata?.albumGain,
    );
    // equal lengths at -20 and -14 LUFS: -16.02 LUFS in energy
    expect(quiet.request.metadata?.albumGain).toBeCloseTo(-1.98, 1);
    expect(loud.request.metadata?.albumPeak).toBeCloseTo(0.2, 3);
    expect(quiet.request.sources).toMatchObject({
      trackGain: 'calculated',
      trackPeak: 'calculated',
      albumGain: 'calculated',
      albumPeak: 'calculated',
    });
  });

  it('measures nothing of an album that has its gains', async () => {
    fakeMeasure.mockClear();
    const albums = new DropAlbums();
    const tagged = item('a/1.flac', 0.1, albums, {
      trackGain: -3,
      albumGain: -4,
    });
    await addReplayGain([tagged], { measure: fakeMeasure });
    expect(fakeMeasure).not.toHaveBeenCalled();
    expect(tagged.request.metadata).toEqual({ trackGain: -3, albumGain: -4 });
  });

  it('keeps the gains a file has, and adds only what it misses', async () => {
    const albums = new DropAlbums();
    const own = item('a/1.flac', 0.1, albums, { trackGain: -3 });
    const other = item('a/2.flac', 0.1, albums);
    await addReplayGain([own, other], { measure: fakeMeasure });
    expect(own.request.metadata?.trackGain).toBe(-3);
    expect(own.request.metadata?.trackPeak).toBeUndefined();
    expect(own.request.metadata?.albumGain).toBe(2);
  });

  it('gives a file of a cue sheet only the album gain', async () => {
    const albums = new DropAlbums();
    const sheet = item('a/album.flac', 0.1, albums);
    sheet.tracks[0].segment = { start: 0, end: 3 };
    await addReplayGain([sheet], { measure: fakeMeasure });
    expect(sheet.request.metadata?.trackGain).toBeUndefined();
    expect(sheet.request.metadata?.albumGain).toBe(2);
  });

  it('gives no album gain when a file of it cannot be measured', async () => {
    const albums = new DropAlbums();
    const fine = item('a/1.flac', 0.1, albums);
    const broken = item('a/2.flac', 0.1, albums);
    const measure = vi.fn(async (file: Blob) => {
      if ((await file.text()) && file === (await broken.file())) {
        throw new Error('cannot decode');
      }
      return fakeMeasure(file);
    });
    await addReplayGain([fine, broken], { measure });
    expect(fine.request.metadata?.trackGain).toBe(2);
    expect(fine.request.metadata?.albumGain).toBeUndefined();
    expect(broken.request.metadata?.trackGain).toBeUndefined();
  });

  it('leaves replacements alone, and tells how far it is', async () => {
    const albums = new DropAlbums();
    const replacing = item('a/1.flac', 0.1, albums);
    replacing.request.replaces = 'Old/1.mp3';
    const progress = vi.fn();
    await addReplayGain([replacing], { measure: fakeMeasure, progress });
    expect(replacing.request.metadata).toEqual({});
    expect(progress).toHaveBeenCalledWith(0, 0);
  });
});
