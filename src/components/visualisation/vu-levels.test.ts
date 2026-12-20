import { describe, expect, it } from 'vitest';
import { needlePosition, needleTarget, vuPosition } from './vu-levels';

const level = (db: number) => new Float32Array(64).fill(10 ** (db / 20));

describe('vuPosition', () => {
  it('has +3 at the end, and 0 at about 70%', () => {
    expect(vuPosition(3)).toBe(1);
    expect(vuPosition(0)).toBeCloseTo(0.708, 3);
    expect(vuPosition(-20)).toBeCloseTo(0.071, 3);
  });
});

describe('needleTarget', () => {
  it('reads -10 dB as 0 VU', () => {
    expect(needleTarget(level(-10))).toBeCloseTo(vuPosition(0));
    expect(needleTarget(level(-13))).toBeCloseTo(vuPosition(-3));
  });
  it('rests in silence, and stops just past the scale', () => {
    expect(needleTarget(new Float32Array(64))).toBe(0);
    expect(needleTarget(level(0))).toBe(1.04);
  });
});

describe('needlePosition', () => {
  it('gets to 99% in 300 ms, however many frames that takes', () => {
    expect(needlePosition(0, 1, 300)).toBeCloseTo(0.99);
    expect(needlePosition(1, 0, 300)).toBeCloseTo(0.01);
    let position = 0;
    for (let i = 0; i < 30; i++) position = needlePosition(position, 1, 10);
    expect(position).toBeCloseTo(0.99);
  });
});
