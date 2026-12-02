import { describe, expect, it } from 'vitest';
import { resolveMediaResourceUrl } from './node-mp3stream';

describe('node-mp3stream media resource URLs', () => {
  it('upgrades same-server media URLs for an HTTPS server', () => {
    expect(
      resolveMediaResourceUrl(
        'http://music.example:2443/api/media/token',
        'https://music.example:2443',
      ),
    ).toBe('https://music.example:2443/api/media/token');
  });

  it('preserves other-host URLs and URLs for HTTP servers', () => {
    expect(
      resolveMediaResourceUrl(
        'http://cdn.example/media/token',
        'https://music.example:2443',
      ),
    ).toBe('http://cdn.example/media/token');
    expect(
      resolveMediaResourceUrl(
        'http://music.example:2443/api/media/token',
        'http://music.example:2443',
      ),
    ).toBe('http://music.example:2443/api/media/token');
  });
});
