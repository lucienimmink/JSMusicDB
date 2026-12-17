import { describe, expect, it } from 'vitest';
import {
  bandwidthQ,
  EqImportError,
  formatApo,
  parseApo,
  presetName,
  shelfQ,
} from './apo';
import type { Band } from './model';

/** The start of an AutoEQ ParametricEQ.txt, as AutoEQ writes them. */
const AUTOEQ = `Preamp: -6.4 dB
Filter 1: ON LSC Fc 105 Hz Gain 6.2 dB Q 0.70
Filter 2: ON PK Fc 186 Hz Gain -2.9 dB Q 0.71
Filter 3: ON PK Fc 2735 Hz Gain 3.6 dB Q 1.80
Filter 4: ON HSC Fc 10000 Hz Gain -1.7 dB Q 0.70
`;

const only = (text: string) => {
  const { bands } = parseApo(`Preamp: 0 dB\n${text}`);
  expect(bands).toHaveLength(1);
  return bands[0];
};

describe('parseApo', () => {
  it('reads an AutoEQ preset as it is', () => {
    const parsed = parseApo(AUTOEQ, 'Sennheiser HD 600 ParametricEQ.txt');
    expect(parsed.name).toBe('Sennheiser HD 600');
    expect(parsed.preamp).toBe(-6.4);
    expect(parsed.notes).toEqual([]);
    expect(parsed.bands).toEqual([
      { type: 'low-shelf', frequency: 105, q: 0.7, gain: 6.2, enabled: true },
      { type: 'peak', frequency: 186, q: 0.71, gain: -2.9, enabled: true },
      { type: 'peak', frequency: 2735, q: 1.8, gain: 3.6, enabled: true },
      {
        type: 'high-shelf',
        frequency: 10000,
        q: 0.7,
        gain: -1.7,
        enabled: true,
      },
    ]);
  });

  it('reads every type, and a filter that is off', () => {
    expect(only('Filter: ON LPQ Fc 10000 Hz Q 0.400').type).toBe('low-pass');
    expect(only('Filter: ON HPQ Fc 30 Hz Q 0.5').type).toBe('high-pass');
    expect(only('Filter: ON BP Fc 1000 Hz Q 0.100')).toMatchObject({
      type: 'band-pass',
      q: 0.1,
    });
    expect(only('Filter: ON AP Fc 900 Hz Q 0.707').type).toBe('all-pass');
    expect(only('Filter: ON PEQ Fc 100 Hz Gain 1 dB Q 2').type).toBe('peak');
    expect(
      only('Filter 9: OFF PK Fc 50.0 Hz Gain -10.0 dB Q 2.50').enabled,
    ).toBe(false);
  });

  it("uses APO's defaults for a filter without Q", () => {
    expect(only('Filter: ON LP Fc 3000 Hz').q).toBeCloseTo(Math.SQRT1_2, 9);
    expect(only('Filter: ON HP Fc 30 Hz').q).toBeCloseTo(Math.SQRT1_2, 9);
    expect(only('Filter: ON NO Fc 50 Hz').q).toBe(30);
    // a shelf: S 0.9, at its midpoint
    expect(only('Filter: ON LS Fc 100 Hz Gain 5 dB')).toMatchObject({
      frequency: 100,
      q: shelfQ(0.9, 5),
    });
  });

  it('turns a shelf slope into Q, at the midpoint for LSC and HSC', () => {
    expect(only('Filter: ON LSC 10.8 dB Fc 300 Hz Gain 5.0 dB')).toMatchObject({
      frequency: 300,
      q: shelfQ(0.9, 5),
    });
    expect(only('Filter: ON HSC 12 dB Fc 100 Hz Gain -6 dB').q).toBeCloseTo(
      Math.SQRT1_2,
      9,
    );
  });

  it('moves a corner-frequency shelf to its midpoint, as APO does', () => {
    const low = only('Filter: ON LS 12dB Fc 100 Hz Gain 6 dB');
    expect(low.frequency).toBeCloseTo(100 * Math.pow(10, 6 / 80), 9);
    expect(low.q).toBeCloseTo(Math.SQRT1_2, 9);
    const high = only('Filter: ON HS 6dB Fc 500 Hz Gain 5.0 dB');
    expect(high.frequency).toBeCloseTo(500 / Math.pow(10, 5 / 80 / 0.5), 9);
    expect(high.q).toBeCloseTo(shelfQ(0.5, 5), 9);
    // LS with Q is a corner too: S from the Q
    const withQ = only(
      'Filter: ON LS Fc 100 Hz Gain 6 dB Q 0.7071067811865476',
    );
    expect(withQ.frequency).toBeCloseTo(100 * Math.pow(10, 6 / 80), 6);
  });

  it('turns a bandwidth in octaves into Q', () => {
    const band = only('Filter: ON PEQ Fc 100 Hz Gain 1.0 dB BW Oct 1');
    expect(band.q).toBeCloseTo(bandwidthQ(1, 100), 9);
    // one octave is Q 1.41 at low frequencies
    expect(band.q).toBeCloseTo(1.4142, 3);
  });

  it('reads lower case, decimal commas, a byte order mark and CRLF', () => {
    const parsed = parseApo(
      '\uFEFFpreamp: -3,5 db\r\nfilter: on pk fc 1000,5 hz gain 2,25 db q 1,5\r\n',
    );
    expect(parsed.preamp).toBe(-3.5);
    expect(parsed.bands[0]).toMatchObject({
      frequency: 1000.5,
      gain: 2.25,
      q: 1.5,
    });
  });

  it('adds preamps up, as APO does', () => {
    expect(parseApo('Preamp: -3 dB\nPreamp: -2.5 dB').preamp).toBe(-5.5);
  });

  it('says what it left out', () => {
    const parsed = parseApo(
      [
        '# a comment',
        'Device: Speakers',
        'Channel: L',
        'Preamp: -2 dB',
        'Filter: ON IIR Order 1 Coefficients 1 0 1 0',
        'Filter: ON PK Fc 100 Hz Gain 3 dB',
        'Filter: ON PK Fc 200 Hz Gain 3 dB',
        'Filter: ON PK Fc 300 Hz Gain 3 dB Q 1',
        'Filter: ON LSC Fc 100 Hz Q 0.7',
        'GraphicEQ: 25 0; 40 1',
      ].join('\n'),
    );
    expect(parsed.bands).toHaveLength(1);
    expect(parsed.notes).toEqual([
      'IIR filters are not supported',
      'A PK filter without a Q or bandwidth (2 times)',
      'A LSC filter without a gain',
      'Left out: Device, Channel, GraphicEQ. Every filter applies to both channels.',
    ]);
  });

  it('keeps values and the number of bands within the limits', () => {
    const many = Array.from(
      { length: 40 },
      (_, i) => `Filter: ON PK Fc ${100 + i} Hz Gain 1 dB Q 1`,
    ).join('\n');
    const parsed = parseApo(
      `Preamp: 6 dB\nFilter: ON PK Fc 5 Hz Gain 50 dB Q 1\n${many}`,
    );
    expect(parsed.bands).toHaveLength(31);
    expect(parsed.bands[0]).toMatchObject({ frequency: 10, gain: 30 });
    expect(parsed.preamp).toBe(0);
    expect(parsed.notes).toEqual([
      'Only the first 31 of 41 filters were kept',
      '1 filter was brought within the equalizer’s limits'.replace('’', "'"),
      'The preamp was brought within −30 to 0 dB',
    ]);
  });

  it('refuses text without an equalizer', () => {
    expect(() => parseApo('hello\nworld')).toThrow(EqImportError);
    expect(() => parseApo('')).toThrow('No equalizer filters were found');
  });

  it('leaves the preamp out when the file has none', () => {
    expect(parseApo('Filter: ON PK Fc 1 Hz Gain 1 dB Q 1').preamp).toBe(
      undefined,
    );
  });
});

describe('presetName', () => {
  it('takes the file name without its folder, extension and suffix', () => {
    expect(presetName('C:\\EQ\\HiFiMAN Sundara ParametricEQ.txt')).toBe(
      'HiFiMAN Sundara',
    );
    expect(presetName('my_speakers.txt')).toBe('my speakers');
    expect(presetName()).toBe('Imported');
  });
});

describe('formatApo', () => {
  const bands: Band[] = [
    { type: 'low-shelf', frequency: 105, q: 0.7, gain: 6.2, enabled: true },
    { type: 'peak', frequency: 2735.25, q: 1.8, gain: -3.333, enabled: false },
    { type: 'low-pass', frequency: 18000, q: 0.7071, gain: 4, enabled: true },
    { type: 'notch', frequency: 50, q: 30, gain: 0, enabled: true },
  ];

  it('writes AutoEQ-style lines, without gain where it does nothing', () => {
    expect(formatApo(-6.42, bands)).toBe(
      [
        'Preamp: -6.4 dB',
        'Filter 1: ON LSC Fc 105 Hz Gain 6.2 dB Q 0.7',
        'Filter 2: OFF PK Fc 2735.3 Hz Gain -3.33 dB Q 1.8',
        'Filter 3: ON LPQ Fc 18000 Hz Q 0.7071',
        'Filter 4: ON NO Fc 50 Hz Q 30',
        '',
      ].join('\n'),
    );
  });

  it('reads back as the same bands', () => {
    const parsed = parseApo(formatApo(-6, bands));
    expect(parsed.preamp).toBe(-6);
    expect(parsed.bands).toEqual(
      bands.map(band => ({
        ...band,
        frequency: Number(band.frequency.toFixed(1)),
        gain:
          band.type === 'low-pass' || band.type === 'notch'
            ? 0
            : Number(band.gain.toFixed(2)),
      })),
    );
  });
});
