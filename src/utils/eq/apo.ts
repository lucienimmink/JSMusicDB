/**
 * Equalizer APO's configuration text, which AutoEQ's ParametricEQ.txt and
 * PEACE's configuration are: reading it into bands, and writing bands as
 * it. What each filter means follows APO's own code (BiQuadFilterFactory,
 * BiQuadFilter and BiQuad): see docs/EQ-PLAN.md, Import and export.
 */
import {
  EQ_LIMITS,
  sanitizeBand,
  sanitizePreamp,
  usesGain,
  type Band,
  type BandType,
} from './model';

/** The sample rate APO's bandwidths are turned into Q at. */
const BANDWIDTH_RATE = 48_000;

export interface ParsedPreset {
  /** From the file name, without AutoEQ's "ParametricEQ". */
  name: string;
  /** The preamp the file gives, in dB, or undefined when it gives none. */
  preamp: number | undefined;
  bands: Band[];
  /** What was left out or changed, in sentences for the user. */
  notes: string[];
}

export class EqImportError extends Error {}

const APO_TYPES: Record<string, BandType> = {
  PK: 'peak',
  PEQ: 'peak',
  MODAL: 'peak',
  LP: 'low-pass',
  LPQ: 'low-pass',
  HP: 'high-pass',
  HPQ: 'high-pass',
  BP: 'band-pass',
  LS: 'low-shelf',
  LSC: 'low-shelf',
  HS: 'high-shelf',
  HSC: 'high-shelf',
  NO: 'notch',
  AP: 'all-pass',
};

/** APO's defaults for a filter without Q: the others need one. */
const DEFAULT_Q: Partial<Record<BandType, number>> = {
  'low-pass': Math.SQRT1_2,
  'high-pass': Math.SQRT1_2,
  'band-pass': Math.SQRT1_2,
  notch: 30,
};

/** APO's shelf slope S for a shelf with neither Q nor a slope. */
const DEFAULT_SHELF_S = 0.9;

const NUMBER = String.raw`([-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[-+]?\d+)?)`;
const FILTER = /^filter\s*\d*\s*:\s*(on|off)\s+([a-z]+)(.*)$/i;
const PREAMP = new RegExp(String.raw`^preamp\s*:\s*${NUMBER}\s*db`, 'i');
const COMMAND = /^([a-z][a-z0-9 ]*?)\s*:/i;
const field = (pattern: string) => new RegExp(pattern + NUMBER, 'i');
const FC = field(String.raw`\bfc\s*`);
const GAIN = field(String.raw`\bgain\s*`);
const Q = field(String.raw`\bq\s*`);
const BW = field(String.raw`\bbw\s+oct\s*`);
const SLOPE = new RegExp(String.raw`^\s*${NUMBER}\s*db`, 'i');

/** A number, with a decimal point or, as some locales write, a comma. */
const toNumber = (text: string) => Number(text.replace(',', '.'));
const read = (pattern: RegExp, text: string) => {
  const match = pattern.exec(text);
  return match ? toNumber(match[1]) : undefined;
};

/** A shelf's Q for APO's slope S, at this gain (Audio EQ Cookbook). */
export const shelfQ = (s: number, gain: number) => {
  const A = Math.pow(10, gain / 40);
  return 1 / Math.sqrt((A + 1 / A) * (1 / s - 1) + 2);
};

/** A shelf's slope S for this Q, at this gain: shelfQ the other way. */
const shelfS = (q: number, gain: number) => {
  const A = Math.pow(10, gain / 40);
  return 1 / ((1 / (q * q) - 2) / (A + 1 / A) + 1);
};

/**
 * The Q of a bandwidth in octaves, as APO works it out (the cookbook's
 * digital bandwidth), at the rate most music plays at.
 */
export const bandwidthQ = (octaves: number, frequency: number) => {
  const w0 = (2 * Math.PI * frequency) / BANDWIDTH_RATE;
  return 1 / (2 * Math.sinh(((Math.LN2 / 2) * octaves * w0) / Math.sin(w0)));
};

type Filter = { band: Band } | { skip: string };

/** One `Filter:` line, as APO's BiQuadFilterFactory reads it. */
const readFilter = (on: boolean, name: string, rest: string): Filter => {
  const type = APO_TYPES[name.toUpperCase()];
  if (!type) return { skip: `${name} filters are not supported` };
  let frequency = read(FC, rest);
  if (frequency === undefined || !(frequency > 0)) {
    return { skip: `A ${name} filter without a frequency` };
  }
  const gain = read(GAIN, rest) ?? 0;
  if (usesGain(type) && read(GAIN, rest) === undefined) {
    return { skip: `A ${name} filter without a gain` };
  }
  let q = read(Q, rest);
  const bandwidth = read(BW, rest);
  if (type === 'low-shelf' || type === 'high-shelf') {
    const slope = read(SLOPE, rest);
    const corner = !name.toUpperCase().endsWith('C');
    let s: number;
    if (q !== undefined) {
      s = shelfS(q, gain);
    } else if (slope !== undefined) {
      s = slope / 12;
      q = shelfQ(s, gain);
    } else {
      // no Q and no slope: APO's own default, at the midpoint
      return {
        band: band(type, frequency, shelfQ(DEFAULT_SHELF_S, gain), gain, on),
      };
    }
    if (corner) {
      // APO turns the corner into the midpoint this way (BiQuadFilter)
      const factor = Math.pow(10, Math.abs(gain) / 80 / s);
      frequency =
        type === 'low-shelf' ? frequency * factor : frequency / factor;
    }
    return { band: band(type, frequency, q, gain, on) };
  }
  if (q === undefined && bandwidth !== undefined) {
    q = bandwidthQ(bandwidth, frequency);
  }
  q ??= DEFAULT_Q[type];
  if (q === undefined || !(q > 0)) {
    return { skip: `A ${name} filter without a Q or bandwidth` };
  }
  return { band: band(type, frequency, q, usesGain(type) ? gain : 0, on) };
};

const band = (
  type: BandType,
  frequency: number,
  q: number,
  gain: number,
  enabled: boolean,
): Band => ({ type, frequency, q, gain, enabled });

/** A preset's name from its file name, such as "HD 600 ParametricEQ.txt". */
export const presetName = (filename = '') =>
  filename
    .replace(/^.*[\\/]/, '')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[\s_-]*parametric[\s_-]*eq$/i, '')
    .replace(/[_]+/g, ' ')
    .trim() || 'Imported';

const plural = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

/**
 * Reads Equalizer APO text: its preamps (added up, as APO does) and its
 * filters. Lines it cannot use are left out, and said in `notes`.
 */
export const parseApo = (text: string, filename?: string): ParsedPreset => {
  let preamp: number | undefined;
  const bands: Band[] = [];
  const skipped = new Map<string, number>();
  const commands = new Set<string>();
  let clamped = 0;
  const skip = (reason: string) =>
    skipped.set(reason, (skipped.get(reason) ?? 0) + 1);

  for (const raw of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const filter = FILTER.exec(line);
    if (filter) {
      const result = readFilter(
        filter[1].toUpperCase() === 'ON',
        filter[2],
        filter[3],
      );
      if ('skip' in result) {
        skip(result.skip);
        continue;
      }
      const safe = sanitizeBand(result.band)!;
      if (
        safe.frequency !== result.band.frequency ||
        safe.q !== result.band.q ||
        safe.gain !== result.band.gain
      ) {
        clamped++;
      }
      bands.push(safe);
      continue;
    }
    const amp = PREAMP.exec(line);
    if (amp) {
      preamp = (preamp ?? 0) + toNumber(amp[1]);
      continue;
    }
    const command = COMMAND.exec(line);
    if (command) commands.add(command[1].trim());
  }

  if (!bands.length && preamp === undefined) {
    throw new EqImportError('No equalizer filters were found');
  }

  const notes: string[] = [];
  for (const [reason, count] of skipped) {
    notes.push(count > 1 ? `${reason} (${count} times)` : reason);
  }
  if (bands.length > EQ_LIMITS.maxBands) {
    notes.push(
      `Only the first ${EQ_LIMITS.maxBands} of ${bands.length} filters were kept`,
    );
    bands.length = EQ_LIMITS.maxBands;
  }
  if (clamped) {
    notes.push(
      `${plural(clamped, 'filter was', 'filters were')} brought within the equalizer's limits`,
    );
  }
  if (commands.size) {
    notes.push(
      `Left out: ${[...commands].join(', ')}. Every filter applies to both channels.`,
    );
  }
  if (preamp !== undefined && sanitizePreamp(preamp) !== preamp) {
    notes.push('The preamp was brought within −30 to 0 dB');
  }
  return {
    name: presetName(filename),
    preamp: preamp === undefined ? undefined : sanitizePreamp(preamp),
    bands,
    notes,
  };
};

const EXPORT_TYPES: Record<BandType, string> = {
  peak: 'PK',
  'low-shelf': 'LSC',
  'high-shelf': 'HSC',
  'low-pass': 'LPQ',
  'high-pass': 'HPQ',
  'band-pass': 'BP',
  notch: 'NO',
  'all-pass': 'AP',
};

/** A number for APO: a point, and no more decimals than needed. */
const fixed = (value: number, decimals: number) =>
  String(Number(value.toFixed(decimals)));

/** The bands and preamp as Equalizer APO text, as AutoEQ writes it. */
export const formatApo = (preamp: number, bands: readonly Band[]) =>
  [
    `Preamp: ${fixed(preamp, 1)} dB`,
    ...bands.map((band, i) => {
      const parts = [
        `Filter ${i + 1}: ${band.enabled ? 'ON' : 'OFF'} ${EXPORT_TYPES[band.type]}`,
        `Fc ${fixed(band.frequency, 1)} Hz`,
      ];
      if (usesGain(band.type)) parts.push(`Gain ${fixed(band.gain, 2)} dB`);
      parts.push(`Q ${fixed(band.q, 4)}`);
      return parts.join(' ');
    }),
    '',
  ].join('\n');
