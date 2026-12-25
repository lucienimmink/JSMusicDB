// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const stored = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  get: async (key: string) => stored.get(key),
  set: async (key: string, value: unknown) => void stored.set(key, value),
  createStore: () => ({}),
}));
vi.mock('../utils/colour', () => ({ syncThemeColor: vi.fn() }));
vi.mock('../utils/settings', () => ({
  getSettingByName: async () => stored.get('choice') ?? '',
}));

const { SkinService } = await import('./skin-service');
type Plugins = Parameters<InstanceType<typeof SkinService>['sync']>[0];

const DUSK = ':root { --radius-large: 0px; }';
const DAWN = ':root { --radius-large: 40px; }';
const skin = (id: string) => ({
  entry: {},
  item: {
    key: `${id}/${id}`,
    title: id,
    address: `https://music.example/plugins/${id}/1.0.0/skin.css`,
  },
});
const plugins = (state: object = {}) =>
  ({
    supported: true,
    listError: undefined,
    skins: () => [],
    toLoad: () => false,
    ...state,
  }) as unknown as Plugins;
const shown = () =>
  document.adoptedStyleSheets
    .flatMap(sheet => [...sheet.cssRules])
    .map(rule => rule.cssText)
    .join();

describe('the skin', () => {
  const fetched = vi.fn();
  let service: InstanceType<typeof SkinService>;
  beforeEach(() => {
    stored.clear();
    document.adoptedStyleSheets = [];
    fetched.mockReset().mockImplementation(async (address: string) => ({
      ok: true,
      text: async () => (address.includes('dawn') ? DAWN : DUSK),
    }));
    vi.stubGlobal('fetch', fetched);
    service = new SkinService();
  });

  it('is the app its own until one is chosen, and switches', async () => {
    const both = [skin('dusk'), skin('dawn')];
    const list = plugins({ skins: () => both });
    await service.sync(list);
    expect(shown()).toBe('');
    stored.set('choice', 'dusk/dusk');
    await service.sync(list);
    await service.sync(list);
    expect(shown()).toContain('0px');
    expect(fetched).toHaveBeenCalledOnce();
    stored.set('choice', 'dawn/dawn');
    await service.sync(list);
    expect(shown()).toContain('40px');
    stored.set('choice', '');
    await service.sync(list);
    expect(shown()).toBe('');
  });

  it('is there from the start the next time, while its plugin loads', async () => {
    stored.set('choice', 'dusk/dusk');
    stored.set('skin', { key: 'dusk/dusk', css: DUSK });
    await service.restore();
    expect(shown()).toContain('0px');
    await service.sync(plugins({ supported: undefined }));
    await service.sync(plugins({ listError: 'offline' }));
    await service.sync(plugins({ toLoad: (id: string) => id === 'dusk' }));
    expect(shown()).toContain('0px');
  });

  it('is not restored when another one was chosen since', async () => {
    stored.set('choice', 'dawn/dawn');
    stored.set('skin', { key: 'dusk/dusk', css: DUSK });
    await service.restore();
    expect(shown()).toBe('');
  });

  it('goes with its plugin', async () => {
    stored.set('choice', 'dusk/dusk');
    stored.set('skin', { key: 'dusk/dusk', css: DUSK });
    await service.restore();
    await service.sync(plugins());
    expect(shown()).toBe('');
  });

  it('keeps what shows when a stylesheet does not load, and tries again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    stored.set('choice', 'dusk/dusk');
    const list = plugins({ skins: () => [skin('dusk')] });
    fetched.mockResolvedValueOnce({ ok: false, status: 500 });
    await service.sync(list);
    expect(shown()).toBe('');
    await service.sync(list);
    expect(shown()).toContain('0px');
  });
});
