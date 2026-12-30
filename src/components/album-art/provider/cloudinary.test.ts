import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  baseImageUrl,
  cloudinaryImageUrl,
  isEmptyCloudinaryUrl,
} from './cloudinary';

describe('Cloudinary artwork URLs', () => {
  const base =
    'https://res.cloudinary.com/jsmusicdb-com/image/fetch/f_auto,q_auto';

  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [1, 200],
    [1.5, 200],
    [2, 400],
    [3, 400],
    [0.5, 200],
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

  it('asks for few sizes, whatever the list, the window or the screen', () => {
    const sizes = (density: number, dimensions: number[]) => {
      vi.stubGlobal('devicePixelRatio', density);
      return dimensions.map(dimension => {
        const url = cloudinaryImageUrl(
          'https://images.example/a.jpg',
          base,
          dimension,
          true,
        );
        return Number(/w_(\d+)/.exec(url)?.[1]);
      });
    };
    const lists = [40, 48, 50, 70, 74, 75, 96];
    expect(new Set(sizes(1, lists))).toEqual(new Set([100]));
    expect(new Set(sizes(2, lists))).toEqual(new Set([100, 200]));
    // the grids of a computer and a phone share one, which is made ready
    expect(sizes(1, [235, 270])).toEqual([400, 400]);
    expect(sizes(2.6, [160, 190])).toEqual([400, 400]);
    expect(baseImageUrl('https://images.example/a.jpg', true)).toBe(
      `${base},w_400,h_400,c_lfill/https://images.example/a.jpg`,
    );
    // no larger than the largest
    expect(sizes(2, [250, 420, 1300])).toEqual([600, 1200, 1600]);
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
      `${base},w_200,h_200,c_thumb,g_faces/https://www.arielext.org/data/cache/artist.jpg`,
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
      `${base},w_400,h_400,c_lfill/https://www.arielext.org/data/cache/album.jpg`,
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
    ).toBe(`${base},w_200,h_200,c_lfill/https://images.example/album.jpg`);
  });
});
