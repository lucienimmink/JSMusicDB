// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PluginList } from '../../api/node-mp3stream/index.js';

vi.mock('idb-keyval', () => ({
  createStore: () => ({}),
  get: async () => undefined,
  set: async () => {},
}));

const { pluginContext } = await import('../../services/contexts');
const { PluginService } = await import('../../services/plugin-service');
await import('./plugins-view');

class TestRoot extends HTMLElement {}
customElements.define('plugins-view-test-root', TestRoot);

const plugin = (enabled: boolean) => ({
  manifest: {
    id: 'scrobbles',
    name: 'Scrobbles',
    version: '1.0.0',
    description: 'Saved scrobbles',
    jsmusicdb: '^4.7 || ^5.0',
    entry: 'index.js',
    contributes: { pages: [{ path: '/saved', title: 'Saved scrobbles' }] },
  },
  enabled,
  installedAt: '2026-12-14T10:00:00.000Z',
  baseUrl: '/plugins/scrobbles/1.0.0/',
});

const render = async (list: PluginList) => {
  const service = new PluginService({
    api: {
      server: async () => 'https://music.example',
      list: async () => list,
      install: vi.fn(),
      setEnabled: vi.fn(),
      remove: vi.fn(),
    },
    whenIdle: () => {},
  });
  const root = new TestRoot();
  new ContextProvider(root, { context: pluginContext, initialValue: service });
  document.body.append(root);
  const view = document.createElement('plugins-view');
  root.append(view);
  await service.refresh();
  await view.updateComplete;
  return view;
};

describe('<plugins-view>', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('links to the pages of the plugins that are on', async () => {
    const view = await render({ canManage: true, plugins: [plugin(true)] });
    const rows = [...view.shadowRoot!.querySelectorAll('a.row')];
    expect(rows).toHaveLength(1);
    expect(rows[0].getAttribute('href')).toBe('/plugins/scrobbles/saved');
    expect(rows[0].querySelector('.row-title')?.textContent).toBe(
      'Saved scrobbles',
    );
    expect(rows[0].querySelector('.row-subtitle')?.textContent).toBe(
      'Scrobbles',
    );
  });

  it('says so when no plugin has a page', async () => {
    const view = await render({ canManage: true, plugins: [plugin(false)] });
    expect(view.shadowRoot!.querySelector('a.row')).toBeNull();
    expect(view.shadowRoot!.querySelector('.status-title')?.textContent).toBe(
      'No plugin pages',
    );
  });
});
