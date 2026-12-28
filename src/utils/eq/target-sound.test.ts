import { describe, expect, it } from 'vitest';
import type { PlaybackTarget } from '../../api/node-mp3stream/playback';
import { equalizerSound, takesEqualizer } from './target-sound';

const band = (more = {}) => ({
  type: 'peak',
  frequency: 1000,
  q: 1,
  gain: -3,
  enabled: true,
  ...more,
});
const eq = (preset = {}, enabled = true) => ({
  enabled,
  activePresetId: 'p',
  presets: [
    {
      id: 'p',
      name: 'Mine',
      autoPreamp: false,
      preamp: -4,
      bands: [band()],
      ...preset,
    },
  ],
});

describe('equalizerSound', () => {
  it('has the preamp and the bands that are on', () => {
    expect(
      equalizerSound(
        eq({
          bands: [
            band(),
            band({ type: 'high-pass', frequency: 30 }),
            band({ frequency: 5000, enabled: false }),
          ],
        }),
        0.25,
      ),
    ).toEqual({
      balance: 0.25,
      equalizer: {
        preamp: -4,
        bands: [
          { type: 'peak', frequency: 1000, q: 1, gain: -3 },
          { type: 'high-pass', frequency: 30, q: 1 },
        ],
      },
    });
  });

  it('works out an automatic preamp, so that a boost does not clip', () => {
    const { equalizer } = equalizerSound(
      eq({ autoPreamp: true, preamp: 0, bands: [band({ gain: 6 })] }),
      0,
    );
    expect(equalizer!.preamp).toBeCloseTo(-6, 1);
  });

  it('leaves out what does nothing', () => {
    expect(equalizerSound(eq({}, false), 0)).toEqual({});
    expect(equalizerSound(undefined, undefined)).toEqual({});
  });
});

describe('takesEqualizer', () => {
  const target = (sound: boolean, output?: object) =>
    ({ capabilities: { sound }, output }) as unknown as PlaybackTarget;

  it('is for a player that shares its DAC, and not for one that knows only ReplayGain', () => {
    expect(takesEqualizer(target(true, { mode: 'shared' }))).toBe(true);
    expect(takesEqualizer(target(true))).toBe(false);
    expect(takesEqualizer(target(false, { mode: 'exclusive' }))).toBe(false);
    expect(takesEqualizer(undefined)).toBe(false);
  });
});
