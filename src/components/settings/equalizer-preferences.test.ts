// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const stored = vi.hoisted(() => ({ settings: {} as Record<string, unknown> }));
vi.mock('idb-keyval', () => ({
  createStore: () => ({}),
  get: async () => stored.settings,
  set: async () => {},
}));

const { settingsContext } = await import('../../services/contexts');
const { SettingsService } = await import('../../services/settings-service');
await import('./equalizer-preferences');
const { SubpageEvent } = await import('./subpage-event');
type EqSettings = import('../../utils/eq/model').EqSettings;

class TestRoot extends HTMLElement {}
customElements.define('equalizer-preferences-test-root', TestRoot);

type Page = HTMLElement & {
  updateComplete: Promise<boolean>;
  import(text: string, filename?: string): void;
};

const AUTOEQ = `Preamp: -5.2 dB
Filter 1: ON LSC Fc 105 Hz Gain 5.5 dB Q 0.70
Filter 2: ON PK Fc 3000 Hz Gain -2 dB Q 2
Filter 3: ON IIR Order 1 Coefficients 1 0 1 0
`;

describe('equalizer-preferences', () => {
  let service: InstanceType<typeof SettingsService>;
  let page: Page;
  let changes: { setting: string; value: unknown }[];
  const $ = <T extends Element = HTMLElement>(selector: string) =>
    page.shadowRoot!.querySelector<T>(selector)!;
  const $$ = (selector: string) => [
    ...page.shadowRoot!.querySelectorAll<HTMLElement>(selector),
  ];
  const settle = async () => {
    await new Promise(resolve => setTimeout(resolve));
    await page.updateComplete;
  };
  const lastEq = () =>
    changes.filter(({ setting }) => setting === 'eq').at(-1)!
      .value as EqSettings;
  const open = async () => {
    $('.equalizer-row').click();
    await settle();
  };

  beforeEach(async () => {
    stored.settings = {};
    service = new SettingsService();
    changes = [];
    service.on('change', change => changes.push(change));
    vi.spyOn(service, 'set').mockImplementation(async (setting, value) => {
      service.notifyChange({ setting, value } as never);
    });
    const root = new TestRoot();
    new ContextProvider(root, {
      context: settingsContext,
      initialValue: service,
    });
    document.body.append(root);
    page = document.createElement('equalizer-preferences') as unknown as Page;
    root.append(page);
    await settle();
  });
  afterEach(() => {
    document.body.replaceChildren();
    vi.useRealTimers();
  });

  it('shows the equalizer off and the balance in the centre', () => {
    expect($('.equalizer-row').textContent).toContain('Off');
    expect($<HTMLInputElement>('#balance').value).toBe('0');
    expect($('.reset-balance').hidden).toBe(true);
  });

  it('plays the balance while it moves, snaps to the centre, stores it once let go', async () => {
    const slider = $<HTMLInputElement>('#balance');
    slider.value = '30';
    slider.dispatchEvent(new Event('input'));
    expect(changes.at(-1)).toMatchObject({ setting: 'balance', value: 0.3 });
    expect(service.set).not.toHaveBeenCalled();
    slider.value = '-3';
    slider.dispatchEvent(new Event('change'));
    expect(slider.value).toBe('0');
    expect(service.set).toHaveBeenCalledWith('balance', 0, page);
  });

  it('opens the equalizer as a sub-page', async () => {
    const subpages: (string | undefined)[] = [];
    page.addEventListener(SubpageEvent.eventName, event =>
      subpages.push(
        (event as InstanceType<typeof SubpageEvent>).subpage?.title,
      ),
    );
    await open();
    expect(subpages).toEqual(['Equalizer']);
    expect($('#preset')).toBeTruthy();
    expect($('.no-bands')).toBeTruthy();
  });

  it('makes a Custom preset when a band is added to Flat', async () => {
    await open();
    $('.add-band').click();
    await settle();
    const eq = lastEq();
    expect(eq.presets.map(preset => preset.name)).toEqual(['Flat', 'Custom']);
    expect(eq.activePresetId).toBe(eq.presets[1].id);
    expect(eq.presets[0].bands).toEqual([]);
    expect(eq.presets[1].bands).toEqual([
      { type: 'peak', frequency: 632, q: 1, gain: 0, enabled: true },
    ]);
    expect($$('.band')).toHaveLength(1);
    expect($('.band').getAttribute('aria-label')).toBe('Band 1, peak, 632 Hz');
  });

  it('imports APO text as a new preset, and says what it left out', async () => {
    await open();
    page.import(AUTOEQ, 'HD 600 ParametricEQ.txt');
    await settle();
    const eq = lastEq();
    expect(eq.enabled).toBe(true);
    const preset = eq.presets.find(({ id }) => id === eq.activePresetId)!;
    expect(preset).toMatchObject({
      name: 'HD 600',
      autoPreamp: false,
      preamp: -5.2,
      source: 'Equalizer APO',
    });
    expect(preset.bands).toHaveLength(2);
    expect($('.import-notes').textContent).toContain(
      'IIR filters are not supported',
    );
    expect($$('.band')).toHaveLength(2);
  });

  it('keeps the bands in order of frequency as one changes', async () => {
    await open();
    page.import(AUTOEQ, 'HD 600.txt');
    await settle();
    const frequency = $<HTMLInputElement>('.band:nth-child(1) .frequency');
    frequency.value = '5000';
    frequency.dispatchEvent(new Event('change'));
    await settle();
    const bands = lastEq().presets.at(-1)!.bands;
    expect(bands.map(band => band.frequency)).toEqual([3000, 5000]);
    expect(bands[1].type).toBe('low-shelf');
  });

  it('steps the frequency with the arrow keys, finer with Shift', async () => {
    await open();
    $('.add-band').click();
    await settle();
    const frequency = $<HTMLInputElement>('.frequency');
    frequency.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowUp', cancelable: true }),
    );
    expect(lastEq().presets[1].bands[0].frequency).toBe(709);
    frequency.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        shiftKey: true,
        cancelable: true,
      }),
    );
    expect(lastEq().presets[1].bands[0].frequency).toBe(689);
  });

  it('removes a band, but never the last one', async () => {
    await open();
    page.import(AUTOEQ, 'HD 600.txt');
    await settle();
    expect($$('.remove').filter(button => !button.hidden)).toHaveLength(2);
    $('.band:nth-child(1) .remove').click();
    await settle();
    expect(
      lastEq()
        .presets.at(-1)!
        .bands.map(band => band.type),
    ).toEqual(['peak']);
    expect($('.remove').hidden).toBe(true);
  });

  it('stores changes once they stop', async () => {
    await open();
    page.import(AUTOEQ, 'HD 600.txt');
    await settle();
    vi.mocked(service.set).mockClear();
    vi.useFakeTimers();
    const slider = $<HTMLInputElement>('.band:nth-child(2) .gain-slider');
    for (const gain of ['-1', '0', '1']) {
      slider.value = gain;
      slider.dispatchEvent(new Event('input'));
    }
    expect(service.set).not.toHaveBeenCalled();
    expect(lastEq().presets.at(-1)!.bands[1].gain).toBe(1);
    vi.advanceTimersByTime(300);
    expect(service.set).toHaveBeenCalledTimes(1);
  });

  it('follows a change from elsewhere, such as a plugin', async () => {
    await open();
    service.notifyChange({
      setting: 'eq',
      value: {
        enabled: true,
        activePresetId: 'p',
        presets: [
          {
            id: 'p',
            name: 'From a plugin',
            autoPreamp: true,
            preamp: 0,
            bands: [],
            owner: 'autoeq',
          },
        ],
      },
    });
    await settle();
    expect(
      $<HTMLSelectElement>('#preset').selectedOptions[0].textContent,
    ).toContain('From a plugin');
    expect($('.preset-row').textContent).toContain('Made by the plugin autoeq');
  });
});

describe('equalizer-preferences while a device on the network plays', () => {
  it('says the sound settings work on this device only, and shows them again after', async () => {
    const { targetsContext } = await import('../../services/contexts');
    const { TargetsService } = await import('../../services/targets-service');
    const targets = new TargetsService();
    targets.handle({
      type: 'target-added',
      target: {
        id: 'dlna:uuid:tv',
        type: 'dlna',
        name: 'Living room',
        available: true,
        capabilities: {
          play: true,
          pause: true,
          stop: true,
          seek: true,
          volume: false,
          mute: false,
        },
      },
    });
    const root = new TestRoot();
    new ContextProvider(root, {
      context: settingsContext,
      initialValue: new SettingsService(),
    });
    new ContextProvider(root, {
      context: targetsContext,
      initialValue: targets,
    });
    document.body.append(root);
    const page = document.createElement('equalizer-preferences') as any;
    root.append(page);
    await page.updateComplete;
    expect(page.shadowRoot.querySelector('.equalizer-row')).not.toBeNull();

    await targets.select('dlna:uuid:tv');
    await page.updateComplete;
    expect(page.shadowRoot.querySelector('.equalizer-row')).toBeNull();
    expect(page.shadowRoot.querySelector('#balance')).toBeNull();
    expect(page.shadowRoot.textContent).toContain(
      'Music plays on Living room: the equalizer and the balance work on this device only.',
    );

    targets.handle({ type: 'target-removed', targetId: 'dlna:uuid:tv' });
    await page.updateComplete;
    expect(page.shadowRoot.querySelector('.equalizer-row')).not.toBeNull();
    document.body.replaceChildren();
  });

  it('has a switch to use them on a DAC player that shares its device', async () => {
    stored.settings = {};
    const { targetsContext } = await import('../../services/contexts');
    const { TargetsService } = await import('../../services/targets-service');
    const targets = new TargetsService();
    const dac = (mode: 'exclusive' | 'shared') => ({
      id: 'jsmusicdb:dac',
      type: 'jsmusicdb' as const,
      name: 'Headphone DAC',
      available: true,
      capabilities: {
        play: true,
        pause: true,
        stop: true,
        seek: true,
        volume: false,
        mute: false,
        sound: mode === 'shared',
      },
      output: { mode, canSwitch: true },
    });
    targets.handle({ type: 'target-added', target: dac('exclusive') });
    const settings = new SettingsService();
    const set = vi.spyOn(settings, 'set').mockResolvedValue(undefined);
    const root = new TestRoot();
    new ContextProvider(root, {
      context: settingsContext,
      initialValue: settings,
    });
    new ContextProvider(root, {
      context: targetsContext,
      initialValue: targets,
    });
    document.body.append(root);
    const page = document.createElement('equalizer-preferences') as any;
    root.append(page);
    await targets.select('jsmusicdb:dac');
    await page.updateComplete;
    expect(page.shadowRoot.querySelector('.equalizer-row')).toBeNull();
    expect(page.shadowRoot.textContent).toContain(
      'choose Shared for it under Play on',
    );

    targets.handle({ type: 'target-updated', target: dac('shared') });
    await page.updateComplete;
    expect(page.shadowRoot.querySelector('.equalizer-row')).not.toBeNull();
    expect(page.shadowRoot.textContent).toContain('Use on Headphone DAC');
    const input = page.shadowRoot.querySelector('[name="use-on-device"]');
    expect(input.checked).toBe(false);
    input.click();
    expect(set).toHaveBeenLastCalledWith(
      'soundTargets',
      ['jsmusicdb:dac'],
      page,
    );
    await page.updateComplete;
    input.click();
    expect(set).toHaveBeenLastCalledWith('soundTargets', [], page);
    document.body.replaceChildren();
  });
});
