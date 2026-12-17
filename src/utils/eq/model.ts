/**
 * The parametric equalizer's bands and presets. A band is four values, as in
 * Easy Effects: a type, a frequency, a Q and a gain; the types and what Q
 * means for each are those of Equalizer APO (shelves: midpoint frequency and
 * Q, as APO's LSC/HSC that AutoEQ writes).
 */

export const BAND_TYPES = [
  'peak',
  'low-shelf',
  'high-shelf',
  'low-pass',
  'high-pass',
  'band-pass',
  'notch',
  'all-pass',
] as const;
export type BandType = (typeof BAND_TYPES)[number];

export interface Band {
  type: BandType;
  /** In Hz. */
  frequency: number;
  q: number;
  /** In dB; used by peaks and shelves only, kept for the others. */
  gain: number;
  enabled: boolean;
}

export interface EqPreset {
  id: string;
  name: string;
  /** The preamp follows the bands: minus the curve's highest point. */
  autoPreamp: boolean;
  /** In dB, when not automatic. */
  preamp: number;
  bands: Band[];
  /** Where it was imported from, such as AutoEQ. */
  source?: string;
  /** The id of the plugin that made it; the user's own have none. */
  owner?: string;
}

export const EQ_LIMITS = {
  minFrequency: 10,
  maxFrequency: 24_000,
  minQ: 0.1,
  maxQ: 30,
  maxGain: 30,
  minPreamp: -30,
  maxBands: 31,
} as const;

/** The range a new band is placed in, and the graph shows. */
export const AUDIBLE = { min: 20, max: 20_000 } as const;

export const FLAT_PRESET_ID = 'flat';

export const flatPreset = (): EqPreset => ({
  id: FLAT_PRESET_ID,
  name: 'Flat',
  autoPreamp: true,
  preamp: 0,
  bands: [],
});

const GAIN_TYPES: ReadonlySet<BandType> = new Set([
  'peak',
  'low-shelf',
  'high-shelf',
]);

/** Whether the band's gain changes its sound. */
export const usesGain = (type: BandType) => GAIN_TYPES.has(type);

export const isBandType = (type: unknown): type is BandType =>
  (BAND_TYPES as readonly unknown[]).includes(type);

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const finite = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/**
 * A band within the limits, from anything: stored settings and plugins can
 * hand over what they like, and the audio must stay stable and bearable.
 */
export const sanitizeBand = (input: unknown): Band | undefined => {
  if (!input || typeof input !== 'object') return undefined;
  const band = input as Partial<Record<keyof Band, unknown>>;
  if (!isBandType(band.type)) return undefined;
  const { minFrequency, maxFrequency, minQ, maxQ, maxGain } = EQ_LIMITS;
  return {
    type: band.type,
    frequency: clamp(finite(band.frequency, 1000), minFrequency, maxFrequency),
    q: clamp(finite(band.q, 1), minQ, maxQ),
    gain: clamp(finite(band.gain, 0), -maxGain, maxGain),
    enabled: band.enabled !== false,
  };
};

/** The preamp within its limits: it only ever lowers the level. */
export const sanitizePreamp = (preamp: unknown) =>
  clamp(finite(preamp, 0), EQ_LIMITS.minPreamp, 0);

/** The bands by frequency, low to high; equal ones keep their order. */
export const sortBands = (bands: readonly Band[]) =>
  [...bands].sort((a, b) => a.frequency - b.frequency);

/**
 * A flat peak band for "Add band", in the middle of the widest gap
 * between the bands, on a log scale, within the audible range.
 */
export const newBand = (bands: readonly Band[]): Band => {
  const edges = [
    AUDIBLE.min,
    ...sortBands(bands)
      .map(({ frequency }) => frequency)
      .filter(frequency => frequency > AUDIBLE.min && frequency < AUDIBLE.max),
    AUDIBLE.max,
  ];
  let low: number = AUDIBLE.min;
  let high: number = AUDIBLE.max;
  let widest = -1;
  for (let i = 1; i < edges.length; i++) {
    const width = Math.log(edges[i] / edges[i - 1]);
    if (width > widest) {
      widest = width;
      low = edges[i - 1];
      high = edges[i];
    }
  }
  return {
    type: 'peak',
    frequency: Math.round(Math.sqrt(low * high)),
    q: 1,
    gain: 0,
    enabled: true,
  };
};

/** The equalizer as stored: on or off, and which preset plays. */
export interface EqSettings {
  enabled: boolean;
  activePresetId: string;
  presets: EqPreset[];
}

export const DEFAULT_EQ_SETTINGS: Readonly<EqSettings> = {
  enabled: false,
  activePresetId: FLAT_PRESET_ID,
  presets: [flatPreset()],
};

/** A preset from anything, or undefined when it has no id or name. */
export const sanitizePreset = (input: unknown): EqPreset | undefined => {
  if (!input || typeof input !== 'object') return undefined;
  const preset = input as Partial<Record<keyof EqPreset, unknown>>;
  if (typeof preset.id !== 'string' || !preset.id) return undefined;
  if (typeof preset.name !== 'string' || !preset.name.trim()) return undefined;
  const bands = (Array.isArray(preset.bands) ? preset.bands : [])
    .map(sanitizeBand)
    .filter((band): band is Band => !!band)
    .slice(0, EQ_LIMITS.maxBands);
  return {
    id: preset.id,
    name: preset.name.trim().slice(0, 100),
    autoPreamp: preset.autoPreamp !== false,
    preamp: sanitizePreamp(preset.preamp),
    bands,
    ...(typeof preset.source === 'string' ? { source: preset.source } : {}),
    ...(typeof preset.owner === 'string' ? { owner: preset.owner } : {}),
  };
};

/**
 * The stored settings, made whole: valid presets with unique ids, Flat
 * first and as it is, and an active preset that exists.
 */
export const sanitizeEqSettings = (input: unknown): EqSettings => {
  const settings = (input && typeof input === 'object' ? input : {}) as Partial<
    Record<keyof EqSettings, unknown>
  >;
  const seen = new Set([FLAT_PRESET_ID]);
  const presets = [flatPreset()];
  for (const raw of Array.isArray(settings.presets) ? settings.presets : []) {
    const preset = sanitizePreset(raw);
    if (!preset || seen.has(preset.id)) continue;
    seen.add(preset.id);
    presets.push(preset);
  }
  const active =
    typeof settings.activePresetId === 'string' &&
    seen.has(settings.activePresetId)
      ? settings.activePresetId
      : FLAT_PRESET_ID;
  return {
    enabled: settings.enabled === true,
    activePresetId: active,
    presets,
  };
};

/** The preset that plays. */
export const activePreset = (settings: EqSettings): EqPreset =>
  settings.presets.find(({ id }) => id === settings.activePresetId) ??
  settings.presets[0] ??
  flatPreset();

/** A new preset id. */
export const presetId = () =>
  globalThis.crypto?.randomUUID?.() ??
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** A name not used yet: "Name", else "Name 2", "Name 3"… */
export const uniqueName = (name: string, presets: readonly EqPreset[]) => {
  const taken = new Set(presets.map(preset => preset.name.toLowerCase()));
  const base = name.trim() || 'Preset';
  if (!taken.has(base.toLowerCase())) return base;
  let n = 2;
  while (taken.has(`${base} ${n}`.toLowerCase())) n++;
  return `${base} ${n}`;
};

/** The balance within -1 (left) to 1 (right). */
export const sanitizeBalance = (balance: unknown) =>
  typeof balance === 'number' && Number.isFinite(balance)
    ? Math.min(Math.max(balance, -1), 1)
    : 0;
