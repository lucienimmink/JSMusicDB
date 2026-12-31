import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { UNUSED_PARSERS, withoutUnused } from './unused-audio-formats.mjs';

const LIB = 'node_modules/music-metadata/lib/';

describe('unused audio formats', () => {
  // a new version of music-metadata may move them, and then they are back
  it.each(Object.entries(UNUSED_PARSERS))('knows %s', (path, name) => {
    expect(readFileSync(LIB + path, 'utf8')).toContain(`class ${name} `);
    expect(withoutUnused(`/x/${LIB}${path}`)).toContain(`class ${name} `);
  });

  it('keeps the formats that the app takes', () => {
    for (const path of [
      'mpeg/MpegParser.js',
      'flac/FlacParser.js',
      'mp4/MP4Parser.js',
      'ogg/OggParser.js',
      'wav/WaveParser.js',
      'apev2/APEv2Parser.js',
      'id3v2/ID3v2Parser.js',
    ]) {
      expect(withoutUnused(`/x/${LIB}${path}`)).toBeUndefined();
    }
  });
});
