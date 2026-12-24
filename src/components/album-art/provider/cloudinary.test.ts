import { afterEach, describe, expect, it, vi } from 'vitest';
import { cloudinaryImageUrl, isEmptyCloudinaryUrl } from './cloudinary';

describe('Cloudinary artwork URLs', () => {
  const base =
    'https://res.cloudinary.com/jsmusicdb-com/image/fetch/f_auto,q_auto';

  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [1, 120],
    [1.5, 180],
    [2, 240],
    [3, 240],
    [0.5, 120],
  ])('asks for sharper art at %s pixels per point', (density, size) => {
    vi.stubGlobal('devicePixelRatio', density);
    const url = 'https://images.example/w_9/h_9.jpg';
    const fresh = cloudinaryImageUrl(url, base, 120, true);
    expect(fresh).toBe(`${base},w_${size},h_${size},c_lfill/${url}`);
    // from the cache: the same, not doubled again
    expect(cloudinaryImageUrl(fresh, base, 120, true)).toBe(fresh);
    expect(cloudinaryImageUrl(url, base, 120, false)).toBe(
      `${base},w_${size},h_${size},c_thumb,g_faces/${url}`,
    );
  });

  it('optimizes cached artist images through Cloudinary', () => {
    expect(
      cloudinaryImageUrl(
        'https://www.arielext.org/data/cache/artist.jpg',
        base,
        180,
        false,
      ),
    ).toBe(
      `${base},w_180,h_180,c_thumb,g_faces/https://www.arielext.org/data/cache/artist.jpg`,
    );
  });

  it('optimizes cached album images through Cloudinary', () => {
    expect(
      cloudinaryImageUrl(
        'https://www.arielext.org/data/cache/album.jpg',
        base,
        300,
        true,
      ),
    ).toBe(
      `${base},w_300,h_300,c_lfill/https://www.arielext.org/data/cache/album.jpg`,
    );
  });

  it('returns no URL when there is no source image', () => {
    expect(cloudinaryImageUrl('', base, 236, false)).toBe('');
    expect(
      cloudinaryImageUrl(
        `${base},w_300,h_300,c_thumb,g_faces/`,
        base,
        236,
        false,
      ),
    ).toBe('');
    expect(
      cloudinaryImageUrl(`${base},w_300,h_300,c_fill/`, base, 236, true),
    ).toBe('');
  });

  it('detects Cloudinary URLs without a source image', () => {
    expect(isEmptyCloudinaryUrl(base, base)).toBe(true);
    expect(isEmptyCloudinaryUrl(`${base}/`, base)).toBe(true);
    expect(
      isEmptyCloudinaryUrl(`${base},w_236,h_236,c_thumb,g_faces/`, base),
    ).toBe(true);
    expect(isEmptyCloudinaryUrl(`${base},w_236,h_236,c_fill/ `, base)).toBe(
      true,
    );
    expect(
      isEmptyCloudinaryUrl(
        `${base},w_236,h_236,c_fill/https://images.example/a.jpg`,
        base,
      ),
    ).toBe(false);
    expect(isEmptyCloudinaryUrl('https://images.example/a.jpg', base)).toBe(
      false,
    );
  });

  it('updates dimensions on previously cached Cloudinary URLs', () => {
    expect(
      cloudinaryImageUrl(
        `${base},w_300,h_300,c_fill/https://images.example/album.jpg`,
        base,
        120,
        true,
      ),
    ).toBe(`${base},w_120,h_120,c_lfill/https://images.example/album.jpg`);
  });
});
