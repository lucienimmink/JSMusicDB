/** Red, green and blue, from 0 to 255. */
type Rgb = [r: number, g: number, b: number];
/** A colour in Oklab: its lightness, then how red and how yellow it is. */
type Lab = [l: number, a: number, b: number];

/** The hues are compared in this many groups, of 15 degrees each. */
const HUES = 24;
/** Below this mean weight an image has no colour to speak of. */
const COLOURLESS = 0.002;

const toLinear = (value: number) => {
  const v = value / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (v: number) => {
  const value = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
  return Math.round(255 * Math.min(1, Math.max(0, value)));
};

// https://bottosson.github.io/posts/oklab/: the space of CSS's oklch()
const toLab = (rgb: Rgb): Lab => {
  const [r, g, b] = rgb.map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};
const fromLab = ([lightness, a, b]: Lab): Rgb => {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
};

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/**
 * How much a colour counts: the more vivid the more, and what is nearly
 * black, white or grey hardly.
 */
const weigh = ([lightness, a, b]: Lab) =>
  Math.max(0, Math.hypot(a, b) - 0.03) *
  clamp((lightness - 0.15) / 0.15) *
  clamp((0.98 - lightness) / 0.08);

const hueOf = ([, a, b]: Lab) =>
  Math.floor(((Math.atan2(b, a) / (2 * Math.PI) + 1) % 1) * HUES) % HUES;

/** The root mean square, which keeps it from turning muddy. */
const average = (pixels: Rgb[]): Rgb => {
  const channel = (i: number) =>
    Math.round(Math.sqrt(sum(pixels.map(rgb => rgb[i] ** 2)) / pixels.length));
  return [channel(0), channel(1), channel(2)];
};

/**
 * The colour an image is known by: the hue with the most vivid pixels wins,
 * and gives the average of its own. So it is a colour that is in the image,
 * where the average of red and green would be a brown that is not. An image
 * without colour, such as a black and white photo, gives the average of all.
 *
 * `data` is that of an ImageData; undefined when all of it is transparent.
 */
export function accentOf(data: ArrayLike<number>): Rgb | undefined {
  const pixels: Rgb[] = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 127) pixels.push([data[i], data[i + 1], data[i + 2]]);
  }
  if (!pixels.length) return undefined;

  const labs = pixels.map(toLab);
  const weights = labs.map(weigh);
  if (sum(weights) / pixels.length < COLOURLESS) return average(pixels);

  const hues = labs.map(hueOf);
  const strength = new Array<number>(HUES).fill(0);
  hues.forEach((hue, i) => (strength[hue] += weights[i]));
  // a colour can sit on the border of two groups: the ones beside it help
  const near = strength.map(
    (own, hue) =>
      own +
      (strength[(hue + 1) % HUES] + strength[(hue + HUES - 1) % HUES]) / 2,
  );
  const best = near.indexOf(Math.max(...near));

  const own = weights.map((weight, i) => {
    const distance = Math.abs(hues[i] - best);
    return Math.min(distance, HUES - distance) <= 1 ? weight : 0;
  });
  const total = sum(own);
  const mean = (part: number) =>
    sum(labs.map((lab, i) => lab[part] * own[i])) / total;
  return fromLab([mean(0), mean(1), mean(2)]);
}
