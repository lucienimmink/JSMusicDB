import { FastAverageColor } from 'fast-average-color';
import { setDocumentStyles } from './document-styles';

export interface RGBColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

type ColorCallback = (color: RGBColor) => void;

export function getDominantColorByURL(url: string, cb: ColorCallback): void {
  const clone = new Image();
  clone.crossOrigin = 'Anonymous';
  clone.addEventListener(
    'load',
    () => {
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      canvas.width = clone.width;
      canvas.height = clone.height;
      if (!context) return;

      context.drawImage(clone, 0, 0);

      const fac = new FastAverageColor();
      const rgb = fac.getColor(canvas).value;
      cb({
        r: Math.floor(rgb[0]),
        g: Math.floor(rgb[1]),
        b: Math.floor(rgb[2]),
        a: 1,
      });
    },
    false,
  );
  clone.src = url;
}
/**
 * Sets the album's dominant colour as the accent. It is theme independent:
 * the themes derive the readable --primary from it, so a theme switch moves
 * the accent in the same style update as every other colour.
 */
export function addCustomCss(colors: { rgba: RGBColor }): void {
  const { rgba } = colors;
  const colour = `rgb(${rgba.r} ${rgba.g} ${rgba.b})`;
  setDocumentStyles('accent', `:root { --dynamic-accent: ${colour}; }`);
  document
    .querySelector('[name="theme-color"]')
    ?.setAttribute('content', colour);
}
export function removeCustomCss(): void {
  setDocumentStyles('accent', undefined);
}
