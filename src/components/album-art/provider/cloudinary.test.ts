import { describe, expect, it } from 'vitest';
import { cloudinaryImageUrl } from './cloudinary';

describe('Cloudinary artwork URLs', () => {
  const base =
    'https://res.cloudinary.com/jsmusicdb-com/image/fetch/f_auto,q_auto';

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
      `${base},w_300,h_300,c_fill/https://www.arielext.org/data/cache/album.jpg`,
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
    ).toBe(`${base},w_120,h_120,c_fill/https://images.example/album.jpg`);
  });
});
