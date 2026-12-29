// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PluginHost } from '../../plugins/api.js';

const db = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  createStore: () => ({}),
  get: async (key: string) => structuredClone(db.get(key)),
  set: async (key: string, value: unknown) =>
    void db.set(key, structuredClone(value)),
  del: async () => {},
  delMany: async () => {},
  keys: async () => [],
}));
vi.mock('../musicdb', () => ({ default: Promise.resolve({}) }));

const { pluginContext } = await import('../../services/contexts');
const { PluginService } = await import('../../services/plugin-service');
const { panelRoom } = await import('./panel-room');
await import('./plugin-home-panels');

const STORED = 'plugin-home-panels';
const stored = () => db.get(STORED) ?? {};
/** Starts with the heights of last time. */
const keep = (heights: Record<string, number>) => {
  db.set(STORED, heights);
  return panelRoom.read();
};

/** Home panels over a service through the real host, not loaded yet. */
const render = (activate: (host: PluginHost) => void) => {
  const service = new PluginService({
    api: {
      server: async () => 'https://music.example',
      list: async () => ({
        canManage: true,
        plugins: [
          {
            manifest: {
              id: 'history',
              name: 'History',
              version: '1.0.0',
              description: 'What you listened to',
              jsmusicdb: '^4.7 || ^5.0',
              entry: 'index.js',
              contributes: {
                homePanels: [{ id: 'this-week', title: 'This week' }],
              },
            },
            enabled: true,
            installedAt: '2026-12-14T10:00:00.000Z',
            baseUrl: '/plugins/history/1.0.0/',
          },
        ],
      }),
      install: vi.fn(),
      setEnabled: vi.fn(),
      remove: vi.fn(),
    },
    whenIdle: () => {},
    importModule: async () => ({ activate }),
  });
  const root = document.createElement('div');
  new ContextProvider(root, { context: pluginContext, initialValue: service });
  document.body.append(root);
  const panels = document.createElement('plugin-home-panels') as HTMLElement & {
    updateComplete: Promise<unknown>;
  };
  root.append(panels);
  return {
    service,
    panels,
    section: async () => {
      await new Promise(resolve => setTimeout(resolve));
      await panels.updateComplete;
      return panels.shadowRoot!.querySelector('section');
    },
  };
};

describe('<plugin-home-panels>', () => {
  beforeEach(async () => {
    await panelRoom.read();
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(190);
  });
  afterEach(() => {
    document.body.replaceChildren();
    db.clear();
    vi.restoreAllMocks();
  });

  it('draws a link at the end of the heading', async () => {
    const { service, section } = render(host =>
      host.homePanels.define(
        'this-week',
        container => container.append('12 scrobbles'),
        { link: { path: '/plugins/history', title: 'Listening history' } },
      ),
    );
    await service.refresh();
    await service.activateAll();

    const heading = (await section())!.querySelector('h2')!;
    expect(heading.classList).toContain('with-link');
    const link = heading.querySelector('a')!;
    expect(link.getAttribute('href')).toBe('/plugins/history');
    expect(link.textContent).toBe('Listening history');
  });

  it('only links within the app', async () => {
    let error: unknown;
    const { service } = render(host => {
      try {
        host.homePanels.define('this-week', () => {}, {
          link: { path: '//evil.example', title: 'Elsewhere' },
        });
      } catch (thrown) {
        error = thrown;
      }
    });
    await service.refresh();
    await service.activateAll();
    expect(String(error)).toContain('a path in the app');
  });

  it('keeps the room of last time until the panel is drawn', async () => {
    await keep({ 'history/this-week': 190 });
    let drawn = () => {};
    const { service, section } = render(host =>
      host.homePanels.define('this-week', async container => {
        await new Promise<void>(resolve => (drawn = resolve));
        container.append('12 scrobbles');
      }),
    );

    // before the server's list, and before the plugin has loaded
    expect((await section())!.style.minHeight).toBe('190px');
    expect((await section())!.getAttribute('aria-hidden')).toBe('true');
    await service.refresh();
    expect((await section())!.style.minHeight).toBe('190px');
    // the same place, now with the panel that is still drawing
    const place = await section();
    await service.activateAll();
    expect(await section()).toBe(place);
    expect(place!.style.minHeight).toBe('190px');
    expect(place!.querySelector('h2')!.textContent!.trim()).toBe('This week');

    drawn();
    await vi.waitFor(() => expect(place!.style.minHeight).toBe(''));
    expect(stored()).toEqual({ 'history/this-week': 190 });
  });

  it('gives the room back when the plugin shows no panel', async () => {
    await keep({ 'history/this-week': 190, 'gone/panel': 50 });
    const { service, section } = render(() => {});
    await service.refresh();
    expect(stored()).toEqual({ 'history/this-week': 190 });
    await service.activateAll();
    expect(await section()).toBeNull();
    expect(stored()).toEqual({});
  });

  it('hides a panel, and draws it again when it is back', async () => {
    let host: PluginHost | undefined;
    const signals: AbortSignal[] = [];
    const { service, section } = render(h => {
      host = h;
      h.homePanels.define('this-week', (container, signal) => {
        signals.push(signal);
        container.append('12 scrobbles');
      });
    });
    await service.refresh();
    await service.activateAll();
    expect(await section()).not.toBeNull();
    expect(stored()).toEqual({ 'history/this-week': 190 });

    host!.homePanels.setHidden('this-week', true);
    expect(await section()).toBeNull();
    expect(signals[0].aborted).toBe(true);
    expect(stored()).toEqual({});

    host!.homePanels.setHidden('this-week', false);
    expect((await section())!.textContent).toContain('12 scrobbles');
    expect(signals).toHaveLength(2);
  });
});
