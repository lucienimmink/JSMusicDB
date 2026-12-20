// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '../musicdb';
import { NextTrack, release } from './next-track';

const track = (id: string) => ({ id }) as Track;

/** An element in the page, as the player has. */
const element = () => {
  const audio = document.createElement('audio');
  audio.load = vi.fn();
  document.body.append(audio);
  return audio;
};

const setup = ({
  url = async (t: Track) => `/stream/${t.id}`,
  start = 0,
} = {}) => {
  const spare = element();
  const connect = vi.fn();
  const next = new NextTrack(
    { spare: () => spare, connect, url: vi.fn(url), start: () => start },
    t => t.id,
  );
  return { next, spare, connect };
};

afterEach(() => document.body.replaceChildren());

describe('NextTrack', () => {
  it('loads the next track in the spare element, tied to the graph', async () => {
    const { next, spare, connect } = setup();
    await next.prepare(track('b'));
    expect(connect).toHaveBeenCalledWith(spare);
    expect(spare.getAttribute('src')).toBe('/stream/b');
    expect(spare.preload).toBe('auto');
    expect(spare.crossOrigin).toBe('anonymous');
  });

  it('starts a cue sheet track where it starts in its file', async () => {
    const { next, spare } = setup({ start: 300 });
    await next.prepare(track('b'));
    expect(spare.currentTime).toBe(300);
  });

  it('asks for the same track once, also when that failed', async () => {
    const url = vi.fn(async () => {
      throw new Error('offline');
    });
    const { next, spare } = setup({ url });
    await next.prepare(track('b'));
    await next.prepare(track('b'));
    expect(url).toHaveBeenCalledOnce();
    expect(spare.getAttribute('src')).toBeNull();
    expect(next.take(track('b'))).toBeUndefined();
  });

  it('gives the element for the track it loaded, once', async () => {
    const { next, spare } = setup();
    await next.prepare(track('b'));
    expect(next.take(track('b'))).toBe(spare);
    expect(next.take(track('b'))).toBeUndefined();
    expect(spare.getAttribute('src')).toBe('/stream/b');
  });

  it('lets go of a track that is not the next one after all', async () => {
    const { next, spare } = setup();
    await next.prepare(track('b'));
    expect(next.take(track('c'))).toBeUndefined();
    expect(spare.getAttribute('src')).toBeNull();
  });

  it('gives no element that let go of its track', async () => {
    const { next, spare } = setup();
    await next.prepare(track('b'));
    release(spare);
    expect(next.take(track('b'))).toBeUndefined();
  });

  it('lets go of an element that is no longer in the page', async () => {
    const { next, spare } = setup();
    await next.prepare(track('b'));
    spare.remove();
    expect(next.take(track('b'))).toBeUndefined();
  });

  it('loads nothing when it was let go of while it asked for the track', async () => {
    let answer!: (url: string) => void;
    const { next, spare } = setup({
      url: () => new Promise<string>(resolve => (answer = resolve)),
    });
    const loading = next.prepare(track('b'));
    next.discard();
    answer('/stream/b');
    await loading;
    expect(spare.getAttribute('src')).toBeNull();
  });

  it('plays a track that failed to load as usual, without asking again', async () => {
    const { next, spare } = setup();
    await next.prepare(track('b'));
    next.failed(spare);
    expect(spare.getAttribute('src')).toBeNull();
    await next.prepare(track('b'));
    expect(spare.getAttribute('src')).toBeNull();
    expect(next.take(track('b'))).toBeUndefined();
  });
});

describe('release', () => {
  it('stops an element and lets go of its audio', () => {
    const audio = element();
    audio.src = '/stream/a';
    const pause = vi.spyOn(audio, 'pause');
    release(audio);
    expect(pause).toHaveBeenCalled();
    expect(audio.getAttribute('src')).toBeNull();
    expect(audio.load).toHaveBeenCalled();
  });
});
