import { describe, expect, it } from 'vitest';
import { balanceGains } from './balance';
import { bandCoefficients, biquadNodeQ, isIirBand } from './coefficients';
import {
  activePreset,
  flatPreset,
  newBand,
  sanitizeBalance,
  sanitizeEqSettings,
  uniqueName,
  sanitizeBand,
  sanitizePreamp,
  sortBands,
  type Band,
  type BandType,
} from './model';
import { autoPreamp, biquadDb, logFrequencies, responseDb } from './response';

const RATE = 48_000;
const band = (type: BandType, frequency: number, gain = 0, q = 1): Band => ({
  type,
  frequency,
  q,
  gain,
  enabled: true,
});
const dbAt = (b: Band, frequency: number, rate = RATE) =>
  biquadDb(bandCoefficients(b, rate), frequency, rate);

describe('bandCoefficients', () => {
  it('peaks at the gain on the frequency and is flat far from it', () => {
    const peak = band('peak', 1000, 6, 1);
    expect(dbAt(peak, 1000)).toBeCloseTo(6, 6);
    expect(dbAt(peak, 20)).toBeCloseTo(0, 1);
    expect(dbAt(band('peak', 1000, -12, 4), 1000)).toBeCloseTo(-12, 6);
  });

  it('is -3 dB at the cutoff for a Butterworth low- and high-pass', () => {
    const q = Math.SQRT1_2;
    expect(dbAt(band('low-pass', 2000, 0, q), 2000)).toBeCloseTo(-3.0103, 3);
    expect(dbAt(band('high-pass', 2000, 0, q), 2000)).toBeCloseTo(-3.0103, 3);
    expect(dbAt(band('low-pass', 2000, 0, q), 50)).toBeCloseTo(0, 3);
    expect(dbAt(band('high-pass', 2000, 0, q), 20_000)).toBeCloseTo(0, 1);
  });

  it('shelves reach the gain at their end and half of it at the midpoint', () => {
    const low = band('low-shelf', 200, 6, Math.SQRT1_2);
    expect(dbAt(low, 1)).toBeCloseTo(6, 2);
    expect(dbAt(low, 200)).toBeCloseTo(3, 6);
    expect(dbAt(low, 20_000)).toBeCloseTo(0, 2);
    const high = band('high-shelf', 5000, -4, 0.9);
    expect(dbAt(high, 5000)).toBeCloseTo(-2, 6);
    expect(dbAt(high, 23_900)).toBeCloseTo(-4, 1);
    expect(dbAt(high, 20)).toBeCloseTo(0, 3);
  });

  it('passes 0 dB at the centre of a band-pass, cuts with a notch', () => {
    expect(dbAt(band('band-pass', 1000, 0, 2), 1000)).toBeCloseTo(0, 6);
    expect(dbAt(band('band-pass', 1000, 0, 2), 100)).toBeLessThan(-20);
    expect(dbAt(band('notch', 1000, 0, 2), 1000)).toBeLessThan(-100);
    expect(dbAt(band('notch', 1000, 0, 2), 100)).toBeCloseTo(0, 1);
  });

  it('leaves the level alone with an all-pass, and ignores a pass gain', () => {
    for (const f of [20, 500, 1000, 8000, 20_000]) {
      expect(dbAt(band('all-pass', 1000, 0, 0.7), f)).toBeCloseTo(0, 9);
    }
    expect(bandCoefficients(band('low-pass', 500, 12), RATE)).toEqual(
      bandCoefficients(band('low-pass', 500, 0), RATE),
    );
  });

  it('stays below Nyquist for a frequency the rate cannot hold', () => {
    const coefficients = bandCoefficients(band('peak', 24_000, 6), 44_100);
    expect(coefficients.b.every(Number.isFinite)).toBe(true);
    expect(dbAt(band('peak', 24_000, 6), 0.49 * 44_100, 44_100)).toBeCloseTo(
      6,
      6,
    );
  });
});

describe('Web Audio mapping', () => {
  it('builds shelves as IIR filters and the rest as biquads', () => {
    expect(isIirBand(band('low-shelf', 100))).toBe(true);
    expect(isIirBand(band('high-shelf', 100))).toBe(true);
    expect(isIirBand(band('peak', 100))).toBe(false);
  });

  it('gives low- and high-pass Q in dB, the others as they are', () => {
    expect(biquadNodeQ(band('low-pass', 100, 0, Math.SQRT1_2))).toBeCloseTo(
      -3.0103,
      3,
    );
    expect(biquadNodeQ(band('high-pass', 100, 0, 1))).toBe(0);
    expect(biquadNodeQ(band('peak', 100, 0, 1.41))).toBe(1.41);
    expect(biquadNodeQ(band('notch', 100, 0, 4))).toBe(4);
  });
});

describe('responseDb', () => {
  it('adds the enabled bands up and leaves the others out', () => {
    const bands = [
      band('peak', 100, 3),
      band('peak', 100, 2),
      { ...band('peak', 100, 10), enabled: false },
    ];
    expect(responseDb(bands, [100], RATE)[0]).toBeCloseTo(5, 6);
    expect(responseDb([], [100, 1000], RATE)).toEqual([0, 0]);
  });
});

describe('logFrequencies', () => {
  it('spaces frequencies evenly on a log scale', () => {
    const frequencies = logFrequencies(4, 10, 10_000);
    [10, 100, 1000, 10_000].forEach((f, i) =>
      expect(frequencies[i]).toBeCloseTo(f, 6),
    );
    expect(logFrequencies(1, 20)).toEqual([20]);
  });
});

describe('autoPreamp', () => {
  it('lowers the level by the curve’s highest point, rounded down', () => {
    expect(autoPreamp([band('peak', 1000, 6.04, 1)], RATE)).toBe(-6.1);
    expect(
      autoPreamp([band('peak', 1000, 4), band('peak', 1000, 2)], RATE),
    ).toBeCloseTo(-6, 6);
  });

  it('is 0 for a curve that only cuts, or for no bands', () => {
    expect(autoPreamp([band('peak', 1000, -6)], RATE)).toBe(0);
    expect(autoPreamp([], RATE)).toBe(0);
  });
});

describe('sanitizeBand', () => {
  it('keeps a valid band as it is', () => {
    const valid = band('high-shelf', 8000, -3, 0.7);
    expect(sanitizeBand(valid)).toEqual(valid);
  });

  it('clamps values to the limits and fills in what is missing', () => {
    expect(
      sanitizeBand({ type: 'peak', frequency: 1, q: 100, gain: -99 }),
    ).toEqual({ type: 'peak', frequency: 10, q: 30, gain: -30, enabled: true });
    expect(
      sanitizeBand({ type: 'notch', frequency: NaN, enabled: false }),
    ).toEqual({
      type: 'notch',
      frequency: 1000,
      q: 1,
      gain: 0,
      enabled: false,
    });
  });

  it('refuses what is not a band', () => {
    expect(sanitizeBand(null)).toBeUndefined();
    expect(sanitizeBand('peak')).toBeUndefined();
    expect(sanitizeBand({ type: 'PK', frequency: 100 })).toBeUndefined();
  });
});

describe('sanitizePreamp', () => {
  it('keeps the preamp between -30 and 0 dB', () => {
    expect(sanitizePreamp(-6.2)).toBe(-6.2);
    expect(sanitizePreamp(3)).toBe(0);
    expect(sanitizePreamp(-80)).toBe(-30);
    expect(sanitizePreamp('loud')).toBe(0);
  });
});

describe('sortBands', () => {
  it('sorts by frequency without changing the bands given', () => {
    const bands = [band('peak', 500), band('notch', 50), band('peak', 5000)];
    expect(sortBands(bands).map(b => b.frequency)).toEqual([50, 500, 5000]);
    expect(bands[0].frequency).toBe(500);
  });
});

describe('newBand', () => {
  it('starts in the middle of the audible range', () => {
    expect(newBand([])).toEqual(band('peak', 632, 0, 1));
  });

  it('goes in the middle of the widest gap, on a log scale', () => {
    const bands = [band('peak', 100), band('peak', 200), band('peak', 400)];
    // the gap from 400 Hz to 20 kHz is the widest
    expect(newBand(bands).frequency).toBe(2828);
  });

  it('ignores bands outside the audible range', () => {
    expect(newBand([band('high-pass', 10), band('low-pass', 22_000)])).toEqual(
      newBand([]),
    );
  });
});

describe('balanceGains', () => {
  it('leaves both channels as they are in the centre', () => {
    expect(balanceGains(0)).toEqual({ left: 1, right: 1 });
  });

  it('turns the far channel down and never the near one', () => {
    const right = balanceGains(0.5);
    expect(right.right).toBe(1);
    expect(right.left).toBeCloseTo(Math.SQRT1_2, 9);
    const left = balanceGains(-1);
    expect(left.left).toBe(1);
    expect(left.right).toBeCloseTo(0, 9);
  });

  it('clamps out-of-range and invalid values', () => {
    expect(balanceGains(5).left).toBeCloseTo(0, 9);
    expect(balanceGains(NaN)).toEqual({ left: 1, right: 1 });
  });
});

describe('sanitizeEqSettings', () => {
  const mine = {
    id: 'mine',
    name: ' Mine ',
    autoPreamp: false,
    preamp: -4,
    bands: [band('peak', 100, 3), { type: 'bogus' }],
  };

  it('starts off, at Flat, when nothing is stored', () => {
    expect(sanitizeEqSettings(undefined)).toEqual({
      enabled: false,
      activePresetId: 'flat',
      presets: [flatPreset()],
    });
  });

  it('keeps valid presets, with Flat first and as it is', () => {
    const settings = sanitizeEqSettings({
      enabled: true,
      activePresetId: 'mine',
      presets: [{ ...flatPreset(), bands: [band('peak', 1, 9)] }, mine],
    });
    expect(settings.enabled).toBe(true);
    expect(settings.presets[0]).toEqual(flatPreset());
    expect(settings.presets[1]).toEqual({
      id: 'mine',
      name: 'Mine',
      autoPreamp: false,
      preamp: -4,
      bands: [band('peak', 100, 3)],
    });
    expect(activePreset(settings).id).toBe('mine');
  });

  it('drops presets without id or name, and doubles', () => {
    const settings = sanitizeEqSettings({
      presets: [mine, { ...mine, name: 'Again' }, { name: 'x' }, { id: 'y' }],
      activePresetId: 'gone',
    });
    expect(settings.presets.map(preset => preset.id)).toEqual(['flat', 'mine']);
    expect(settings.activePresetId).toBe('flat');
  });
});

describe('uniqueName', () => {
  it('numbers a name that is taken', () => {
    const presets = [
      flatPreset(),
      { ...flatPreset(), id: 'a', name: 'HD 600' },
    ];
    expect(uniqueName('HD 650', presets)).toBe('HD 650');
    expect(uniqueName('hd 600', presets)).toBe('hd 600 2');
    expect(
      uniqueName('HD 600', [...presets, { ...presets[1], name: 'HD 600 2' }]),
    ).toBe('HD 600 3');
    expect(uniqueName('  ', presets)).toBe('Preset');
  });
});

describe('sanitizeBalance', () => {
  it('keeps the balance within -1 to 1', () => {
    expect(sanitizeBalance(0.25)).toBe(0.25);
    expect(sanitizeBalance(-3)).toBe(-1);
    expect(sanitizeBalance('left')).toBe(0);
  });
});
