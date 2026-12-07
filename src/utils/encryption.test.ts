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
      'md5 input with mixed words and 42 digits',
      'c8ff9fd9fd61bb29355ea830d67b45a1',
    ],
    ['Björk – Jóga 🎵 日本語', '5932b6f174d6369c128a0350938d1272'],
  ])('hashes %j', (input, expected) => {
    expect(new Encryption().hex_md5(input)).toBe(expected);
  });
});
