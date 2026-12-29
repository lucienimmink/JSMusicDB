import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetWaits } from './art-requests';
import { forgetLoaded, loadImage } from './load-image';

const URL_ = 'https://art.example/a.jpg';
/** What each image that is asked for does, in turn. */
let outcomes: ('load' | 'error')[] = [];

class FakeImage {
  onload?: () => void;
  onerror?: () => void;
  removeAttribute() {}
  set src(_: string) {
    const outcome = outcomes.shift();
    queueMicrotask(() =>
      outcome === 'load' ? this.onload?.() : this.onerror?.(),
    );
  }
}
const answers = (status: number, error?: string) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () =>
        new Response(null, {
          status,
          headers: error ? { 'X-Cld-Error': error } : {},
        }),
    ),
  );

describe('loadImage', () => {
  beforeEach(() => vi.stubGlobal('Image', FakeImage));
  afterEach(() => {
    vi.unstubAllGlobals();
    forgetWaits();
    forgetLoaded();
  });

  it('is refused when it is too large for Cloudinary', async () => {
    outcomes = ['error'];
    answers(400, 'File size too large. Got 23234867. Maximum is 10485760.');
    expect(await loadImage(URL_, {})).toBe('refused');
  });

  it('has only failed when its source was slow', async () => {
    outcomes = ['error'];
    answers(400, 'Error in loading - Timed out reading data from server');
    expect(await loadImage(URL_, {})).toBe('failed');
  });

  it('tries once more when its address answers after all', async () => {
    outcomes = ['error', 'load'];
    answers(200);
    expect(await loadImage(URL_, {})).toBe('loaded');
  });
});
