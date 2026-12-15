/**
 * Loudness as ITU-R BS.1770 / EBU R128 measures it, for ReplayGain 2.0:
 * K-weighted, in 400 ms blocks that overlap by 75%, gated at -70 LUFS and
 * then 10 LU below the ungated loudness. Pure functions: the worker runs
 * them on decoded audio.
 */

/** What one file contributes: its blocks' mean squares, and its peak. */
export interface Measurement {
  /** The K-weighted, channel-weighted mean square of each 400 ms block. */
  blocks: Float64Array;
  /** The largest absolute sample, 1 being full scale. */
  peak: number;
}

/** ReplayGain 2.0's reference loudness. */
export const REFERENCE_LUFS = -18;

type Biquad = { b: [number, number, number]; a: [number, number] };

/** The two filters of the K-weighting, for any sample rate (as libebur128). */
export const kWeighting = (rate: number): [Biquad, Biquad] => {
  // the high shelf: the head's acoustic effect
  let f0 = 1681.974450955533;
  const gain = 3.999843853973347;
  let q = 0.7071752369554196;
  let k = Math.tan((Math.PI * f0) / rate);
  const vh = 10 ** (gain / 20);
  const vb = vh ** 0.4996667741545416;
  let a0 = 1 + k / q + k * k;
  const shelf: Biquad = {
    b: [
      (vh + (vb * k) / q + k * k) / a0,
      (2 * (k * k - vh)) / a0,
      (vh - (vb * k) / q + k * k) / a0,
    ],
    a: [(2 * (k * k - 1)) / a0, (1 - k / q + k * k) / a0],
  };
  // the high pass: RLB weighting
  f0 = 38.13547087602444;
  q = 0.5003270373238773;
  k = Math.tan((Math.PI * f0) / rate);
  a0 = 1 + k / q + k * k;
  const highPass: Biquad = {
    b: [1, -2, 1],
    a: [(2 * (k * k - 1)) / a0, (1 - k / q + k * k) / a0],
  };
  return [shelf, highPass];
};

/** BS.1770's channel weights, in Web Audio's order: L R C LFE SL SR. */
const weightOf = (channel: number, count: number) =>
  count < 4 ? 1 : channel === 3 ? 0 : channel >= 4 ? 1.41 : 1;

/** The blocks and peak of decoded audio, one array per channel. */
export const measure = (
  channels: Float32Array[],
  rate: number,
): Measurement => {
  const hop = Math.round(rate / 10);
  const length = channels[0]?.length ?? 0;
  const segments = new Float64Array(Math.floor(length / hop));
  const [shelf, highPass] = kWeighting(rate);
  let peak = 0;
  channels.forEach((samples, channel) => {
    const weight = weightOf(channel, channels.length);
    // the two filters in a row, with their state
    let x1 = 0,
      x2 = 0,
      y1 = 0,
      y2 = 0,
      z1 = 0,
      z2 = 0;
    let sum = 0;
    for (let index = 0; index < length; index++) {
      const x = samples[index];
      const magnitude = x < 0 ? -x : x;
      if (magnitude > peak) peak = magnitude;
      const y =
        shelf.b[0] * x +
        shelf.b[1] * x1 +
        shelf.b[2] * x2 -
        shelf.a[0] * y1 -
        shelf.a[1] * y2;
      x2 = x1;
      x1 = x;
      const z =
        highPass.b[0] * y +
        highPass.b[1] * y1 +
        highPass.b[2] * y2 -
        highPass.a[0] * z1 -
        highPass.a[1] * z2;
      y2 = y1;
      y1 = y;
      z2 = z1;
      z1 = z;
      sum += z * z;
      if ((index + 1) % hop === 0) {
        const segment = (index + 1) / hop - 1;
        if (weight && segment < segments.length) {
          segments[segment] += weight * sum;
        }
        sum = 0;
      }
    }
  });
  // a block is four segments of 100 ms: 400 ms, every 100 ms
  const blocks = new Float64Array(Math.max(0, segments.length - 3));
  for (let index = 0; index < blocks.length; index++) {
    blocks[index] =
      (segments[index] +
        segments[index + 1] +
        segments[index + 2] +
        segments[index + 3]) /
      (4 * hop);
  }
  return { blocks, peak };
};

const lufsOf = (meanSquare: number) => -0.691 + 10 * Math.log10(meanSquare);

/**
 * The gated loudness of blocks, in LUFS: of one track, or of an album with
 * the blocks of all its tracks. -Infinity for silence.
 */
export const integratedLoudness = (measured: Float64Array[]) => {
  let sum = 0;
  let count = 0;
  for (const blocks of measured) {
    for (const block of blocks) {
      if (lufsOf(block) > -70) {
        sum += block;
        count++;
      }
    }
  }
  if (!count) return -Infinity;
  const threshold = lufsOf(sum / count) - 10;
  sum = 0;
  count = 0;
  for (const blocks of measured) {
    for (const block of blocks) {
      if (lufsOf(block) > -70 && lufsOf(block) > threshold) {
        sum += block;
        count++;
      }
    }
  }
  return count ? lufsOf(sum / count) : -Infinity;
};

/** ReplayGain 2.0: the gain in dB that brings it to -18 LUFS, rounded as tags have it. */
export const replayGainOf = (lufs: number) =>
  Number.isFinite(lufs)
    ? Math.round((REFERENCE_LUFS - lufs) * 100) / 100
    : undefined;
