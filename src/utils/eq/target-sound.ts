import type {
  PlaybackSound,
  PlaybackTarget,
} from '../../api/node-mp3stream/playback';
import {
  activePreset,
  sanitizeBalance,
  sanitizeEqSettings,
  sanitizePreamp,
  usesGain,
} from './model';
import { autoPreamp } from './response';

/** The rate the automatic preamp is worked out at: the player's is not known. */
const RATE = 48_000;

/**
 * Whether a device can play with the equalizer and the balance of this app: a
 * DAC player that shares its device. An older player, which only knows
 * ReplayGain, doesn't say how it uses its device.
 */
export const takesEqualizer = (target: PlaybackTarget | undefined) =>
  !!target?.capabilities.sound && !!target.output;

/** The equalizer and the balance as a device gets them; what does nothing is left out. */
export const equalizerSound = (
  eq: unknown,
  balance: unknown,
): Pick<PlaybackSound, 'balance' | 'equalizer'> => {
  const settings = sanitizeEqSettings(eq);
  const side = sanitizeBalance(balance);
  const preset = activePreset(settings);
  const bands = preset.bands.filter(band => band.enabled);
  const preamp = sanitizePreamp(
    preset.autoPreamp ? autoPreamp(bands, RATE) : preset.preamp,
  );
  return {
    ...(side && { balance: side }),
    ...(settings.enabled &&
      (bands.length || preamp) && {
        equalizer: {
          preamp,
          bands: bands.map(({ type, frequency, q, gain }) => ({
            type,
            frequency,
            q,
            ...(usesGain(type) && { gain }),
          })),
        },
      }),
  };
};
