// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PluginHost } from '../../plugins/api.js';

vi.mock('idb-keyval', () => ({
  createStore: () => ({}),
  get: async () => undefined,
  set: async () => {},
}));

const { pluginContext } = await import('../../services/contexts');
const { PluginService } = await import('../../services/plugin-service');
await import('./plugin-page');

class HistoryPage extends HTMLElement {
  params?: Record<string, string>;
}
customElements.define('history-page', HistoryPage);
class SavedPage extends HTMLElement {
  params?: Record<string, string>;
}
customElements.define('history-saved', SavedPage);

const render = async (route: string) => {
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
                pages: [
                  { path: '/{:period}?', title: 'History' },
                  { path: '/saved', title: 'Saved' },
                ],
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
    importModule: async () => ({
      activate: host => {
        host.pages.define('/{:period}?', { element: 'history-page' });
        host.pages.define('/saved', { element: 'history-saved' });
      },
    }),
    createHost: async (svc, entry, signal) =>
      ({
        pages: {
          define: (path: string, page: never) =>
            svc
              .registry(entry.plugin.manifest.id, signal)
              ?.pages.set(path, page),
        },
      }) as unknown as PluginHost,
  });
  await service.refresh();
  const root = document.createElement('div');
  new ContextProvider(root, { context: pluginContext, initialValue: service });
  document.body.append(root);
  const page = document.createElement('plugin-page') as HTMLElement & {
    route: string;
  };
  page.route = route;
  root.append(page);
  return {
    page,
    shown: <T extends HTMLElement>(selector: string) =>
      vi.waitFor(() => {
        const element = page.shadowRoot!.querySelector<T>(selector);
        expect(element).not.toBeNull();
        return element!;
      }),
  };
};

describe('<plugin-page>', () => {
  afterEach(() => document.body.replaceChildren());

  it('keeps the element of a page when only its params change', async () => {
    const { page, shown } = await render('/plugins/history/month');
    const element = await shown<HistoryPage>('history-page');
    expect(element.params).toEqual({ period: 'month' });

    page.route = '/plugins/history/year';
    await vi.waitFor(() => expect(element.params).toEqual({ period: 'year' }));
    expect(await shown('history-page')).toBe(element);

    page.route = '/plugins/history';
    await vi.waitFor(() => expect(element.params).toEqual({}));
    expect(await shown('history-page')).toBe(element);
  });

  it('sets no params on a page with a plain path', async () => {
    const { shown } = await render('/plugins/history/saved');
    expect((await shown<SavedPage>('history-saved')).params).toBeUndefined();
  });
});
