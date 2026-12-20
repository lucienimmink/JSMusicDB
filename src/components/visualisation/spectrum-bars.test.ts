import { describe, expect, it } from 'vitest';
import { peakHeight } from './peak';
import { bandLevel, bandRanges } from './spectrum-bars';

describe('bandRanges', () => {
  it('divides ten octaves from 20 Hz without holes', () => {
    const bands = bandRanges(4, 48000, 8192);
    expect(bands).toHaveLength(40);
    expect((bands[0].from * 48000) / 8192).toBeCloseTo(20);
    expect((bands[39].to * 48000) / 8192).toBeCloseTo(20480);
    bands.slice(1).forEach((band, i) => expect(band.from).toBe(bands[i].to));
  });
});

describe('bandLevel', () => {
  const bins = (...db: number[]) => new Float32Array(db);

  it('goes from 0 to 1, whatever the volume', () => {
    const band = { from: 0, to: 1 };
    expect(bandLevel(bins(-100, -100), band)).toBe(0);
    expect(bandLevel(bins(-52.75, -52.75), band)).toBeCloseTo(0.5);
    expect(bandLevel(bins(0, 0), band)).toBe(1);
  });

  it('takes the loudest bin of the band', () => {
    const data = bins(-20.5, -85, -52.75, -85, -20.5);
    expect(bandLevel(data, { from: 1, to: 3 })).toBeCloseTo(0.5);
  });

  it('interpolates in a band narrower than a bin', () => {
    const data = bins(-85, -20.5);
    expect(bandLevel(data, { from: 0.25, to: 0.5 })).toBeCloseTo(0.5);
  });

  it('is 0 for silence and above the sample rate', () => {
    const silence = bins(-Infinity, -Infinity, -Infinity);
    expect(bandLevel(silence, { from: 0.5, to: 1.5 })).toBe(0);
    expect(bandLevel(bins(0, 0), { from: 7.5, to: 9 })).toBe(0);
  });

  it('keeps a loud bin next to silence', () => {
    const data = bins(-Infinity, -20.5, -Infinity);
    expect(bandLevel(data, { from: 0.5, to: 1.5 })).toBe(1);
  });
});

describe('peakHeight', () => {
  const peak = { level: 0.8, since: 1000 };

  it('hangs for a moment, and then falls to the bottom', () => {
    expect(peakHeight(peak, 1500)).toBe(0.8);
    expect(peakHeight(peak, 1700)).toBeLessThan(0.8);
    expect(peakHeight(peak, 1900)).toBeLessThan(peakHeight(peak, 1700));
    expect(peakHeight(peak, 9000)).toBe(0);
  });
});
