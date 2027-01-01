import { afterEach, describe, expect, it, vi } from 'vitest';
import { announceTrack } from './announce-track';

const track = (id: string) => ({ id, title: `Track ${id}`, credit: 'Ayreon' });

describe('announceTrack', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('says each track once, in the window that is used', () => {
    const ariaNotify = vi.fn();
    let focus = true;
    vi.stubGlobal('document', { ariaNotify, hasFocus: () => focus });
    announceTrack(track('1'));
    announceTrack(track('1'));
    focus = false;
    announceTrack(track('2'));
    focus = true;
    // it goes on after a pause: that is not a new track
    announceTrack(track('2'));
    announceTrack(track('1'));
    expect(ariaNotify.mock.calls).toEqual([
      ['Track 1, Ayreon'],
      ['Track 1, Ayreon'],
    ]);
  });

  it('is silent in a browser that cannot say it', () => {
    vi.stubGlobal('document', { hasFocus: () => true });
    expect(() => announceTrack(track('3'))).not.toThrow();
  });
});
