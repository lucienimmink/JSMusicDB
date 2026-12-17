import type { Band } from './model';

/** A biquad's coefficients, normalised so that a0 is 1. */
export interface Biquad {
  b: [number, number, number];
  a: [1, number, number];
}

/**
 * The band's biquad, from the Audio EQ Cookbook (Robert Bristow-Johnson),
 * which Equalizer APO and Web Audio's BiquadFilterNode also follow. The
 * frequency stays just under Nyquist, where the filters stay stable.
 */
export const bandCoefficients = (band: Band, sampleRate: number): Biquad => {
  const frequency = Math.min(band.frequency, sampleRate * 0.49);
  const w0 = (2 * Math.PI * frequency) / sampleRate;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * band.q);
  const A = Math.pow(10, band.gain / 40);
  const shelf = 2 * Math.sqrt(A) * alpha;

  let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
  switch (band.type) {
    case 'peak':
      [b0, b1, b2] = [1 + alpha * A, -2 * cos, 1 - alpha * A];
      [a0, a1, a2] = [1 + alpha / A, -2 * cos, 1 - alpha / A];
      break;
    case 'low-shelf':
      b0 = A * (A + 1 - (A - 1) * cos + shelf);
      b1 = 2 * A * (A - 1 - (A + 1) * cos);
      b2 = A * (A + 1 - (A - 1) * cos - shelf);
      a0 = A + 1 + (A - 1) * cos + shelf;
      a1 = -2 * (A - 1 + (A + 1) * cos);
      a2 = A + 1 + (A - 1) * cos - shelf;
      break;
    case 'high-shelf':
      b0 = A * (A + 1 + (A - 1) * cos + shelf);
      b1 = -2 * A * (A - 1 + (A + 1) * cos);
      b2 = A * (A + 1 + (A - 1) * cos - shelf);
      a0 = A + 1 - (A - 1) * cos + shelf;
      a1 = 2 * (A - 1 - (A + 1) * cos);
      a2 = A + 1 - (A - 1) * cos - shelf;
      break;
    case 'low-pass':
      [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
      [a0, a1, a2] = [1 + alpha, -2 * cos, 1 - alpha];
      break;
    case 'high-pass':
      [b0, b1, b2] = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
      [a0, a1, a2] = [1 + alpha, -2 * cos, 1 - alpha];
      break;
    case 'band-pass':
      // constant 0 dB peak gain, as Web Audio's bandpass
      [b0, b1, b2] = [alpha, 0, -alpha];
      [a0, a1, a2] = [1 + alpha, -2 * cos, 1 - alpha];
      break;
    case 'notch':
      [b0, b1, b2] = [1, -2 * cos, 1];
      [a0, a1, a2] = [1 + alpha, -2 * cos, 1 - alpha];
      break;
    case 'all-pass':
      [b0, b1, b2] = [1 - alpha, -2 * cos, 1 + alpha];
      [a0, a1, a2] = [1 + alpha, -2 * cos, 1 - alpha];
      break;
  }
  return { b: [b0 / a0, b1 / a0, b2 / a0], a: [1, a1 / a0, a2 / a0] };
};

/**
 * How the band is built in Web Audio: shelves as an IIRFilterNode with these
 * coefficients, as BiquadFilterNode's shelves have no Q; the rest as a
 * BiquadFilterNode, whose parameters can glide.
 */
export const isIirBand = (band: Band) =>
  band.type === 'low-shelf' || band.type === 'high-shelf';

const BIQUAD_TYPES = {
  peak: 'peaking',
  'low-pass': 'lowpass',
  'high-pass': 'highpass',
  'band-pass': 'bandpass',
  notch: 'notch',
  'all-pass': 'allpass',
} as const satisfies Partial<Record<Band['type'], BiquadFilterType>>;

export type BiquadBandType = keyof typeof BIQUAD_TYPES;

/** The BiquadFilterNode type for a band that is not a shelf. */
export const biquadType = (type: BiquadBandType): BiquadFilterType =>
  BIQUAD_TYPES[type];

/**
 * The value for BiquadFilterNode's Q: Web Audio takes it in dB for low- and
 * high-pass filters, and as it is for the others.
 */
export const biquadNodeQ = (band: Band) =>
  band.type === 'low-pass' || band.type === 'high-pass'
    ? 20 * Math.log10(band.q)
    : band.q;
