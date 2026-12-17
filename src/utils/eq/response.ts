import { bandCoefficients, type Biquad } from './coefficients';
import { AUDIBLE, type Band } from './model';

/** The biquad's gain at this frequency, in dB. */
export const biquadDb = (
  { b, a }: Biquad,
  frequency: number,
  sampleRate: number,
) => {
  const w = (2 * Math.PI * frequency) / sampleRate;
  const [cos1, sin1, cos2, sin2] = [
    Math.cos(w),
    Math.sin(w),
    Math.cos(2 * w),
    Math.sin(2 * w),
  ];
  // H(e^jw) = (b0 + b1 e^-jw + b2 e^-2jw) / (1 + a1 e^-jw + a2 e^-2jw)
  const numRe = b[0] + b[1] * cos1 + b[2] * cos2;
  const numIm = -(b[1] * sin1 + b[2] * sin2);
  const denRe = 1 + a[1] * cos1 + a[2] * cos2;
  const denIm = -(a[1] * sin1 + a[2] * sin2);
  const power =
    (numRe * numRe + numIm * numIm) / (denRe * denRe + denIm * denIm);
  return 10 * Math.log10(power);
};

/** `count` frequencies spaced evenly on a log scale, `min` to `max`. */
export const logFrequencies = (
  count: number,
  min: number = AUDIBLE.min,
  max: number = AUDIBLE.max,
) =>
  Array.from(
    { length: count },
    (_, i) => min * Math.pow(max / min, count > 1 ? i / (count - 1) : 0),
  );

/** The enabled bands' combined gain at each frequency, in dB. */
export const responseDb = (
  bands: readonly Band[],
  frequencies: readonly number[],
  sampleRate: number,
) => {
  const filters = bands
    .filter(band => band.enabled)
    .map(band => bandCoefficients(band, sampleRate));
  return frequencies.map(frequency =>
    filters.reduce(
      (sum, filter) => sum + biquadDb(filter, frequency, sampleRate),
      0,
    ),
  );
};

/**
 * The preamp that keeps the bands from clipping: minus the curve's highest
 * point, rounded down to a tenth of a dB; never above 0.
 */
export const autoPreamp = (bands: readonly Band[], sampleRate: number) => {
  const top = Math.min(AUDIBLE.max, sampleRate * 0.49);
  const peak = Math.max(
    0,
    ...responseDb(bands, logFrequencies(1024, AUDIBLE.min, top), sampleRate),
  );
  return peak > 0 ? -Math.ceil(peak * 10) / 10 : 0;
};
