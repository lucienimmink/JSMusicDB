import { describe, expect, it } from 'vitest';
import { cueSegments, cueTime, parseCue } from './cue';
import { decodePlaylistText } from './decode';

/** As Exact Audio Copy writes one: Windows line endings and code page. */
const EAC = [
  'REM GENRE "Progressive Metal"',
  'REM DATE 2001',
  'REM DISCID 9B0B5B0C',
  'REM COMMENT "ExactAudioCopy v1.6"',
  'REM REPLAYGAIN_ALBUM_GAIN -8.21 dB',
  'REM MUSICBRAINZ_ALBUMID 5d1b0e9c-release',
  'CATALOG 0724353485823',
  'PERFORMER "Opeth"',
  'TITLE "Blackwater Park"',
  'FILE "Opeth - Blackwater Park.wav" WAVE',
  '  TRACK 01 AUDIO',
  '    TITLE "The Leper Affinity"',
  '    PERFORMER "Opeth"',
  '    ISRC NLA320100001',
  '    REM REPLAYGAIN_TRACK_GAIN -7.50 dB',
  '    INDEX 01 00:00:00',
  '  TRACK 02 AUDIO',
  '    TITLE "Bleak"',
  '    INDEX 00 10:21:60',
  '    INDEX 01 10:23:00',
  '  TRACK 03 AUDIO',
  '    TITLE "Café"',
  '    INDEX 01 19:39:37',
].join('\r\n');

const windows1252 = (text: string) =>
  Uint8Array.from(text, char => (char === 'é' ? 0xe9 : char.charCodeAt(0)))
    .buffer;

/** As EAC writes a "Unicode" sheet: UTF-16, little-endian by default. */
const utf16 = (text: string, { bom = true, bigEndian = false } = {}) => {
  const bytes: number[] = bom ? (bigEndian ? [0xfe, 0xff] : [0xff, 0xfe]) : [];
  for (const char of text) {
    const code = char.charCodeAt(0);
    const pair = [code & 0xff, code >> 8];
    bytes.push(...(bigEndian ? pair.reverse() : pair));
  }
  return Uint8Array.from(bytes).buffer;
};

describe('cue times', () => {
  it('are minutes, seconds and frames of 1/75 s', () => {
    expect(cueTime('10:23:00')).toBe(623);
    expect(cueTime('00:01:15')).toBe(1.2);
    expect(cueTime('nonsense')).toBeUndefined();
  });
});

describe('reading a cue sheet', () => {
  it.each([
    ['with a byte order mark', {}],
    ['big-endian', { bigEndian: true }],
    ['without a byte order mark', { bom: false }],
  ])('reads a UTF-16 sheet %s', (_, options) => {
    const sheet = parseCue(decodePlaylistText(utf16(EAC, options), 'a.cue'));
    expect(sheet.title).toBe('Blackwater Park');
    expect(sheet.files[0].name).toBe('Opeth - Blackwater Park.wav');
    expect(sheet.files[0].tracks.map(t => t.title)).toEqual([
      'The Leper Affinity',
      'Bleak',
      'Café',
    ]);
  });

  it('reads an Exact Audio Copy sheet in the Windows code page', () => {
    const sheet = parseCue(decodePlaylistText(windows1252(EAC), 'a.cue'));
    expect(sheet).toMatchObject({
      performer: 'Opeth',
      title: 'Blackwater Park',
      catalog: '0724353485823',
      genre: 'Progressive Metal',
      date: '2001',
      discId: '9B0B5B0C',
      albumGain: -8.21,
      releaseMbid: '5d1b0e9c-release',
    });
    expect(sheet.files).toHaveLength(1);
    expect(sheet.files[0].name).toBe('Opeth - Blackwater Park.wav');
    expect(sheet.files[0].tracks.map(t => t.title)).toEqual([
      'The Leper Affinity',
      'Bleak',
      'Café',
    ]);
    expect(sheet.files[0].tracks[0]).toMatchObject({
      performer: 'Opeth',
      isrc: 'NLA320100001',
      trackGain: -7.5,
    });
    expect(sheet.files[0].tracks[1]).toMatchObject({
      pregap: 621.8,
      start: 623,
    });
  });

  it("keeps a data track's lines out of the album and the tracks", () => {
    const sheet = parseCue(
      [
        'TITLE "Album"',
        'FILE "disc.bin" BINARY',
        '  TRACK 01 AUDIO',
        '    TITLE "One"',
        '    REM REPLAYGAIN_TRACK_GAIN -3 dB',
        '    INDEX 01 00:00:00',
        '  TRACK 02 MODE1/2352',
        '    TITLE "Data"',
        '    PERFORMER "Nobody"',
        '    REM TITLE "Hidden"',
        '    INDEX 01 05:00:00',
      ].join('\n'),
    );
    expect(sheet.title).toBe('Album');
    expect(sheet.performer).toBeUndefined();
    expect(sheet.files[0].tracks).toEqual([
      { number: 1, title: 'One', trackGain: -3, start: 0 },
    ]);
  });

  it('plays each track to the next one, with its pregap in the track before', () => {
    const segments = cueSegments(parseCue(EAC));
    expect(segments.map(s => [s.number, s.start, s.end])).toEqual([
      [1, 0, 623],
      [2, 623, 1179.4933333333333],
      [3, 1179.4933333333333, undefined],
    ]);
  });

  it('plays each file whole when the sheet has a file per track, and skips data tracks', () => {
    const sheet = parseCue(
      [
        'FILE "01.flac" WAVE',
        'TRACK 01 AUDIO',
        'INDEX 01 00:00:00',
        'FILE "02.flac" WAVE',
        'TRACK 02 AUDIO',
        'INDEX 00 00:00:00',
        'INDEX 01 00:01:00',
        'FILE "data.bin" BINARY',
        'TRACK 03 MODE1/2352',
        'INDEX 01 00:00:00',
      ].join('\n'),
    );
    const segments = cueSegments(sheet);
    expect(segments.map(s => [s.file, s.number, s.start, s.end])).toEqual([
      ['01.flac', 1, 0, undefined],
      ['02.flac', 2, 1, undefined],
    ]);
  });

  it('makes audio before track 1 a hidden track when it is longer than two seconds', () => {
    const hidden = cueSegments(
      parseCue(
        'FILE "a.flac" WAVE\nTRACK 01 AUDIO\nINDEX 00 00:00:00\nINDEX 01 03:10:00',
      ),
    );
    expect(hidden.map(s => [s.number, s.start, s.end, s.hidden])).toEqual([
      [0, 0, 190, true],
      [1, 190, undefined, undefined],
    ]);
    const shortGap = cueSegments(
      parseCue('FILE "a.flac" WAVE\nTRACK 01 AUDIO\nINDEX 01 00:01:32'),
    );
    expect(shortGap.map(s => [s.number, s.start])).toEqual([[1, 1 + 32 / 75]]);
  });
});
