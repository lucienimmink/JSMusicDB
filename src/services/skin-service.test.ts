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

  it('has the soft backdrop of Now playing only when it asks for it', async () => {
    const value = () => {
      const all = [...shown().matchAll(/--soft-backdrop:\s*(\d)/g)];
      return all.at(-1)?.[1];
    };
    stored.set('choice', 'dusk/dusk');
    await service.sync(plugins({ skins: () => [skin('dusk')] }));
    expect(value()).toBe('0');
    fetched.mockResolvedValue({
      ok: true,
      text: async () => ':root { --soft-backdrop: 1; }',
    });
    stored.set('choice', 'dawn/dawn');
    await service.sync(plugins({ skins: () => [skin('dawn')] }));
    expect(value()).toBe('1');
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

  describe('one that uses another skin', () => {
    const toasts = vi.fn();
    const system = (uses: object | null) => ({
      entry: {},
      item: { key: 'system/system', title: 'System', uses },
    });
    const dusk = { key: 'dusk/dusk', name: 'Dusk' };
    beforeEach(() => {
      toasts.mockReset();
      stored.set('choice', 'system/system');
      window.addEventListener('show-toast', toasts);
      return () => window.removeEventListener('show-toast', toasts);
    });

    it('shows that one, and starts with it the next time', async () => {
      await service.sync(
        plugins({ skins: () => [system(dusk), skin('dusk')] }),
      );
      expect(shown()).toContain('0px');
      expect(toasts).not.toHaveBeenCalled();
      document.adoptedStyleSheets = [];
      await new SkinService().restore();
      expect(shown()).toContain('0px');
    });

    it('waits for that one to load', async () => {
      const toLoad = (id: string) => id === 'dusk';
      await service.sync(plugins({ skins: () => [system(dusk)], toLoad }));
      expect(toasts).not.toHaveBeenCalled();
    });

    it('says once that it is missing, and has the own look', async () => {
      stored.set('skin', { key: 'system/system', css: DUSK });
      await service.restore();
      expect(shown()).toContain('0px');
      const missing = [system(dusk)];
      await service.sync(plugins({ skins: () => missing }));
      await service.sync(plugins({ skins: () => missing }));
      expect(shown()).toBe('');
      expect(toasts).toHaveBeenCalledOnce();
      expect(toasts.mock.calls[0][0].title).toContain('Dusk');
      // it comes with its plugin
      await service.sync(plugins({ skins: () => [...missing, skin('dusk')] }));
      expect(shown()).toContain('0px');
    });

    it('has the own look without a toast when it asks for that', async () => {
      await service.sync(plugins({ skins: () => [system(null)] }));
      expect(shown()).toBe('');
      expect(toasts).not.toHaveBeenCalled();
    });

    it('does not follow one that uses another in turn', async () => {
      const self = { key: 'system/system', name: 'System' };
      await service.sync(plugins({ skins: () => [system(self)] }));
      expect(shown()).toBe('');
      expect(toasts).toHaveBeenCalledOnce();
    });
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
