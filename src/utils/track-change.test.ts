import { describe, expect, it } from 'vitest';
import type { Track } from '../components/musicdb';
import { TrackChange } from './track-change';

const track = (id: string) => ({ id }) as Track;
const on = (id: string, album: string) =>
  ({ id, album: { name: album, artist: { name: 'x' } } }) as Track;

describe('TrackChange', () => {
  it('does not animate the first track', () => {
    const change = new TrackChange();
    expect(change.show(null, 'up')).toBe(false);
    expect(change.show(track('a'), 'up')).toBe(false);
    expect(change.key).toBe(0);
    expect(change.left).toBeUndefined();
  });

  it('keeps the track that leaves, and counts a change once', () => {
    const change = new TrackChange();
    const a = track('a');
    change.show(a, 'up');
    expect(change.show(track('b'), 'down')).toBe(true);
    // it starts to play: the same track, so nothing moves again
    expect(change.show(track('b'), 'up')).toBe(false);
    expect(change.left).toBe(a);
    expect(change.key).toBe(1);
    expect(change.direction).toBe('down');
  });

  it('starts over after nothing played', () => {
    const change = new TrackChange();
    change.show(track('a'), 'up');
    change.show(null, 'up');
    expect(change.show(track('b'), 'up')).toBe(false);
    expect(change.left).toBeUndefined();
  });

  it('keeps the art while the album stays the same', () => {
    const change = new TrackChange();
    const first = on('a', 'one');
    change.show(first, 'up');
    change.show(on('b', 'two'), 'up');
    expect(change.artKey).toBe(1);
    expect(change.leftArt).toBe(first);
    change.show(on('c', 'two'), 'up');
    expect(change.key).toBe(2);
    expect(change.artKey).toBe(1);
    expect(change.leftArt).toBe(first);
  });
});
