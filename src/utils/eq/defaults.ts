import type { EqPreset, EqSettings } from './model';

/*
 * The equalizer's defaults, apart from the rest of model.ts: the settings
 * need them at startup, and the rest only once the equalizer is used.
 */

export const FLAT_PRESET_ID = 'flat';

export const flatPreset = (): EqPreset => ({
  id: FLAT_PRESET_ID,
  name: 'Flat',
  autoPreamp: true,
  preamp: 0,
  bands: [],
});

/** Off, with only the flat preset. */
export const DEFAULT_EQ_SETTINGS: Readonly<EqSettings> = {
  enabled: false,
  activePresetId: FLAT_PRESET_ID,
  presets: [flatPreset()],
};
