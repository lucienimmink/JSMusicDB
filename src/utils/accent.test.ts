import { describe, expect, it } from 'vitest';
import { accentOf } from './accent';

/** Image data of so many pixels of each colour. */
const image = (...parts: [count: number, ...rgba: number[]][]) =>
  parts.flatMap(([count, r, g, b, a = 255]) =>
    Array.from({ length: count }, () => [r, g, b, a]).flat(),
  );
const close = (actual: number[] | undefined, expected: number[]) =>
  expected.forEach((value, i) =>
    expect(Math.abs(actual![i] - value)).toBeLessThanOrEqual(1),
  );

describe('accentOf', () => {
  it('gives the colour of an image of one colour', () => {
    close(accentOf(image([64, 53, 132, 228])), [53, 132, 228]);
  });

  it('takes one of two colours, not the brown between them', () => {
    close(accentOf(image([40, 200, 30, 30], [24, 30, 140, 40])), [200, 30, 30]);
  });

  it('finds a small logo on black, white or grey', () => {
    for (const grey of [0, 128, 255]) {
      close(
        accentOf(image([950, grey, grey, grey], [50, 220, 20, 40])),
        [220, 20, 40],
      );
    }
  });

  it('keeps the shades of a hue together, also around red', () => {
    // just on both sides of where the hues start again
    const [r, g, b] = accentOf(
      image([30, 200, 40, 90], [30, 200, 40, 70], [40, 40, 90, 200]),
    )!;
    expect(r).toBeGreaterThan(190);
    expect(g).toBeLessThan(50);
    expect(b).toBeGreaterThan(65);
    expect(b).toBeLessThan(95);
  });

  it('gives a grey for an image without colour', () => {
    const [r, g, b] = accentOf(image([32, 20, 20, 20], [32, 200, 200, 200]))!;
    expect([g, b]).toEqual([r, r]);
    expect(r).toBeGreaterThan(110);
    expect(r).toBeLessThan(160);
  });

  it('leaves out what is transparent', () => {
    close(
      accentOf(image([60, 0, 200, 0, 0], [4, 53, 132, 228])),
      [53, 132, 228],
    );
    expect(accentOf(image([64, 0, 0, 0, 0]))).toBeUndefined();
  });
});
