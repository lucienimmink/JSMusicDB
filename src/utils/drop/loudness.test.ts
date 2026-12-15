import { describe, expect, it } from 'vitest';
import { integratedLoudness, measure, replayGainOf } from './loudness';

const sine = (amplitude: number, seconds: number, rate = 48000, hz = 997) =>
  Float32Array.from(
    { length: seconds * rate },
    (_, index) => amplitude * Math.sin((2 * Math.PI * hz * index) / rate),
  );

describe('loudness', () => {
  it('measures a full scale 1 kHz sine in both channels as 0 LUFS, as BS.1770 says', () => {
    const wave = sine(1, 5);
    const { blocks, peak } = measure([wave, wave], 48000);
    expect(integratedLoudness([blocks])).toBeCloseTo(0, 1);
    expect(peak).toBeCloseTo(1, 3);
  });

  it('measures the same at another sample rate', () => {
    const wave = sine(0.1, 5, 44100);
    const { blocks } = measure([wave, wave], 44100);
    expect(integratedLoudness([blocks])).toBeCloseTo(-20, 1);
  });

  it('leaves silence out, and gates quiet parts of an album', () => {
    const loud = sine(0.1, 5);
    const silence = new Float32Array(5 * 48000);
    const track = measure([loud, loud], 48000);
    const quiet = measure([silence, silence], 48000);
    expect(integratedLoudness([quiet.blocks])).toBe(-Infinity);
    // the silent track does not make the album quieter
    expect(integratedLoudness([track.blocks, quiet.blocks])).toBeCloseTo(
      -20,
      1,
    );
  });

  it('gives the ReplayGain 2.0 gain against -18 LUFS', () => {
    expect(replayGainOf(-20)).toBe(2);
    expect(replayGainOf(-9.234)).toBe(-8.77);
    expect(replayGainOf(-Infinity)).toBeUndefined();
  });
});
