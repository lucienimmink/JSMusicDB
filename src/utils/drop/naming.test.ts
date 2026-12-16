import { DEFAULT_SCHEME } from '@addasoft/titleformat';
import { describe, expect, it } from 'vitest';
import { preview, SAMPLE } from './naming';

describe('naming preview', () => {
  it('shows where the default scheme saves a track', () => {
    expect(preview(DEFAULT_SCHEME.tracks, SAMPLE)).toEqual({
      path: 'Pink Floyd/Pink Floyd - The Wall/Pink Floyd - The Wall - 2.06 - Comfortably Numb.flac',
      missing: [],
    });
  });

  it('keeps the name of a file of a cue sheet: the pattern gives its folder', () => {
    const file = {
      metadata: {
        albumArtist: 'Ayreon',
        album: 'The Theory Of Everything',
      },
      relativePath: 'Drop/Ayreon - The Theory Of Everything - SideA.flac',
    };
    expect(
      preview(DEFAULT_SCHEME.singleFile, file, { keepName: true }),
    ).toEqual({
      path: 'Ayreon/Ayreon - The Theory Of Everything/Ayreon - The Theory Of Everything - SideA.flac',
      missing: [],
    });
  });

  it('names the fields that are empty', () => {
    const result = preview('%genre%/%composer% - %title%', SAMPLE);
    expect(result).toMatchObject({ missing: ['composer'] });
  });

  it('gives the problems of a pattern that cannot be used', () => {
    expect(preview('$nope(%title%)', SAMPLE)).toMatchObject({
      problems: [expect.stringContaining('nope')],
    });
    expect(preview('  ', SAMPLE)).toEqual({
      problems: ['The pattern is empty'],
    });
  });
});
