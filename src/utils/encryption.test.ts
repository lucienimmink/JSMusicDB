import { describe, expect, it } from 'vitest';
import { Encryption } from './encryption';

describe('Encryption.hex_md5', () => {
  it.each([
    ['', 'd41d8cd98f00b204e9800998ecf8427e'],
    [
      'The quick brown fox jumps over the lazy dog',
      '9e107d9d372bb6826bd81d3542a419d6',
    ],
    [
      'api_keyabcmethodauth.getSessiontoken123secret',
      '4663363f172b3dfc6da1fff707bd6ee2',
    ],
    ['Björk – Jóga 🎵 日本語', '5932b6f174d6369c128a0350938d1272'],
  ])('hashes %j', (input, expected) => {
    expect(new Encryption().hex_md5(input)).toBe(expected);
  });
});
