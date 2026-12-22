// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import type { Track } from '../musicdb';
import { cannotPlay } from './play-on-menu';

const device = (formats?: string[], available = true) =>
  ({ id: 'cast:tv', name: 'TV', type: 'cast', available, formats }) as never;
const file = (url: string) =>
  ({ id: url, source: { url } }) as unknown as Track;

describe('cannotPlay', () => {
  it('says why a device cannot play a track', () => {
    expect(cannotPlay(device(undefined, false), file('a.flac'))).toBe(
      'Not available',
    );
    expect(
      cannotPlay(device(), { ...file('a.flac'), local: { key: 'a' } } as never),
    ).toBe('A dropped file plays on this device only');
    expect(
      cannotPlay(device(['audio/mpeg', 'audio/flac']), file('a.ape')),
    ).toBe("Can't play APE");
  });

  it('lets a device play what it names, by any of its names', () => {
    expect(
      cannotPlay(device(['audio/x-flac']), file('a.flac')),
    ).toBeUndefined();
    expect(
      cannotPlay(device(['audio/mpeg;q=1']), file('a.mp3')),
    ).toBeUndefined();
    // a device that lists nothing is tried
    expect(cannotPlay(device(), file('a.ape'))).toBeUndefined();
  });
});
