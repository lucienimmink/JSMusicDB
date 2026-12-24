import { describe, expect, it } from 'vitest';
import { avifSources } from './avif-sources.mjs';

describe('avifSources', () => {
  it('puts an image in a picture that offers AVIF first', () => {
    expect(
      avifSources(
        '<img class="light-only" src="../public/assets/a.webp" srcset="./images/a-960.webp 960w, ../public/assets/a.webp 1920w" sizes="100vw" alt="A" />',
      ),
    ).toBe(
      '<picture class="light-only"><source type="image/avif" srcset="./images/a-960.avif 960w, ./images/a.avif 1920w" sizes="100vw" />' +
        '<img src="../public/assets/a.webp" srcset="./images/a-960.webp 960w, ../public/assets/a.webp 1920w" sizes="100vw" alt="A" /></picture>',
    );
  });

  it('keeps the order of the sources in a picture: phone, then the rest', () => {
    expect(
      avifSources(
        '<picture class="dark-only"><source media="(max-width: 640px)" srcset="./images/a-xs.webp" /><img src="./images/a.webp" alt="" /></picture>',
      ),
    ).toBe(
      '<picture class="dark-only"><source type="image/avif" media="(max-width: 640px)" srcset="./images/a-xs.avif" />' +
        '<source media="(max-width: 640px)" srcset="./images/a-xs.webp" />' +
        '<source type="image/avif" srcset="./images/a.avif" /><img src="./images/a.webp" alt="" /></picture>',
    );
  });

  it('preloads the AVIF, and leaves other images alone', () => {
    expect(
      avifSources(
        '<link rel="preload" as="image" href="../public/assets/a.webp" /><img src="icon.png" alt="" />',
      ),
    ).toBe(
      '<link rel="preload" as="image" type="image/avif" href="./images/a.avif" /><img src="icon.png" alt="" />',
    );
  });
});
