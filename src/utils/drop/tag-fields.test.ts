import { parseBlob } from 'music-metadata';
import { describe, expect, it } from 'vitest';
import { tagsFromPath, toFileTags } from './tag-fields';

/**
 * A small real FLAC file: STREAMINFO and Vorbis comments, no audio. It is
 * enough for music-metadata to read, as the worker does.
 */
const flac = (
  comments: Record<string, string>,
  { sampleRate = 44100, channels = 2, bits = 16, seconds = 180 } = {},
) => {
  const block = (type: number, body: Uint8Array<ArrayBuffer>, last = false) => {
    const header = new Uint8Array(4);
    header[0] = (last ? 0x80 : 0) | type;
    header[1] = (body.length >> 16) & 0xff;
    header[2] = (body.length >> 8) & 0xff;
    header[3] = body.length & 0xff;
    return [header, body];
  };
  const info = new Uint8Array(34);
  const view = new DataView(info.buffer);
  view.setUint16(0, 4096);
  view.setUint16(2, 4096);
  const samples = sampleRate * seconds;
  // 20 bits rate, 3 bits channels - 1, 5 bits bits - 1, 36 bits samples
  const packed =
    (BigInt(sampleRate) << 44n) |
    (BigInt(channels - 1) << 41n) |
    (BigInt(bits - 1) << 36n) |
    BigInt(samples);
  view.setBigUint64(10, packed);
  const encoder = new TextEncoder();
  const vendor = encoder.encode('test');
  const entries = Object.entries(comments).map(([key, value]) =>
    encoder.encode(`${key}=${value}`),
  );
  const size =
    4 + vendor.length + 4 + entries.reduce((sum, e) => sum + 4 + e.length, 0);
  const vorbis = new Uint8Array(size);
  const comment = new DataView(vorbis.buffer);
  let offset = 0;
  comment.setUint32(offset, vendor.length, true);
  vorbis.set(vendor, (offset += 4));
  offset += vendor.length;
  comment.setUint32(offset, entries.length, true);
  offset += 4;
  for (const entry of entries) {
    comment.setUint32(offset, entry.length, true);
    vorbis.set(entry, (offset += 4));
    offset += entry.length;
  }
  return new Blob([
    encoder.encode('fLaC'),
    ...block(0, info),
    ...block(4, vorbis, true),
  ]);
};

const read = async (blob: Blob, name = 'song.flac') =>
  toFileTags(await parseBlob(blob, { duration: true }), name);

describe('reading the tags of a dropped file', () => {
  it('reads the fields a track needs, as node-mp3stream reads them', async () => {
    const tags = await read(
      flac(
        {
          TITLE: 'Bleak',
          ARTIST: 'Opeth',
          'ALBUM ARTIST': 'Opeth',
          ALBUM: 'Blackwater Park',
          DATE: '2001-03-12',
          DISCNUMBER: '1',
          TOTALDISCS: '1',
          TRACKNUMBER: '3',
          TOTALTRACKS: '8',
          REPLAYGAIN_TRACK_GAIN: '-7.5 dB',
          REPLAYGAIN_ALBUM_GAIN: '-8.25 dB',
          MUSICBRAINZ_ALBUMID: 'release-id',
          MUSICBRAINZ_TRACKID: 'recording-id',
        },
        { sampleRate: 96000, bits: 24 },
      ),
    );
    expect(tags).toMatchObject({
      title: 'Bleak',
      artist: 'Opeth',
      albumArtist: 'Opeth',
      album: 'Blackwater Park',
      year: 2001,
      disc: 1,
      number: 3,
      trackTotal: 8,
      trackGain: -7.5,
      albumGain: -8.25,
      releaseMbid: 'release-id',
      recordingMbid: 'recording-id',
      type: 'flac',
      samplerate: 96000,
      bitsPerSample: 24,
      channels: 2,
      duration: 180,
    });
  });

  it('reads both spellings of the album artist, as foobar2000 does', async () => {
    expect(
      (await read(flac({ ALBUMARTIST: 'Various Artists' }))).albumArtist,
    ).toBe('Various Artists');
    expect(
      (await read(flac({ 'ALBUM ARTIST': 'Various Artists' }))).albumArtist,
    ).toBe('Various Artists');
  });

  it('finds a cue sheet in the file itself', async () => {
    const sheet =
      'FILE "album.flac" WAVE\n  TRACK 01 AUDIO\n    INDEX 01 00:00:00';
    expect((await read(flac({ CUESHEET: sheet }))).cuesheet).toBe(sheet);
  });

  it('leaves out what the file does not say', async () => {
    const tags = await read(flac({}));
    expect(tags.title).toBeUndefined();
    expect(tags.number).toBeUndefined();
    expect(tags.picture).toBeUndefined();
  });
});

describe('the path, for a file without tags', () => {
  it('reads Artist/Album/01 - Title', () => {
    expect(tagsFromPath('Opeth/Blackwater Park/03 - Bleak.flac')).toMatchObject(
      {
        artist: 'Opeth',
        albumArtist: 'Opeth',
        album: 'Blackwater Park',
        number: 3,
        title: 'Bleak',
      },
    );
  });

  it('reads Artist - Album/01 Title', () => {
    expect(tagsFromPath('Opeth - Damnation/01 Windowpane.mp3')).toMatchObject({
      artist: 'Opeth',
      album: 'Damnation',
      number: 1,
      title: 'Windowpane',
    });
  });

  it('reads a disc in the number', () => {
    expect(tagsFromPath('Opeth - Deliverance/2-03 Master.flac')).toMatchObject({
      disc: 2,
      number: 3,
      title: 'Master',
    });
  });

  it('keeps a name without a number as the title', () => {
    expect(tagsFromPath('Intro.mp3')).toMatchObject({ title: 'Intro' });
  });
});
