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
await import('./plugins-preferences');

class TestRoot extends HTMLElement {}
customElements.define('plugins-preferences-test-root', TestRoot);

const zip = () =>
  new File(['PK'], 'starter-1.0.0.zip', { type: 'application/zip' });

/** The page over a server whose list is `list`. */
const render = async (list: PluginList | null) => {
  const install = vi.fn(async () => ({
    manifest: {
      id: 'starter',
      name: 'Starter',
      version: '1.0.0',
      description: 'An example',
      jsmusicdb: '^4.7',
      entry: 'index.js',
    },
    enabled: false,
    installedAt: '2026-12-14T10:00:00.000Z',
    baseUrl: '/plugins/starter/1.0.0/',
  }));
  const service = new PluginService({
    api: {
      server: async () => 'https://music.example',
      list: async () => list,
      install,
      setEnabled: vi.fn(),
      remove: vi.fn(),
    },
    whenIdle: () => {},
  });
  const root = new TestRoot();
  new ContextProvider(root, { context: pluginContext, initialValue: service });
  document.body.append(root);
  const page = document.createElement('plugins-preferences');
  root.append(page);
  await service.refresh();
  await (page as unknown as { updateComplete: Promise<void> }).updateComplete;
  return { page, install, service };
};

const starter = (enabled = true) => ({
  manifest: {
    id: 'starter',
    name: 'Starter',
    version: '1.0.0',
    description: 'An example',
    jsmusicdb: '^4.7',
    entry: 'index.js',
    contributes: {
      settings: [
        {
          key: 'greeting',
          type: 'text' as const,
          title: 'Greeting',
          default: 'Hi',
        },
      ],
    },
  },
  enabled,
  installedAt: '2026-12-14T10:00:00.000Z',
  baseUrl: '/plugins/starter/1.0.0/',
});

const settled = (page: Element) =>
  (page as unknown as { updateComplete: Promise<void> }).updateComplete;

afterEach(() => document.body.replaceChildren());

describe('Preferences › Plugins', () => {
  it('lets a plugin manager install the first plugin', async () => {
    const { page, install } = await render({ canManage: true, plugins: [] });
    const root = page.shadowRoot!;

    expect(root.querySelector('.status-title')?.textContent).toBe(
      'No plugins yet',
    );
    const input = root.querySelector<HTMLInputElement>(
      '.status-page input[type=file]',
    )!;
    expect(input.closest('label')?.textContent).toContain('Install a plugin');

    const file = zip();
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() =>
      expect(install).toHaveBeenCalledWith('https://music.example', file),
    );
  });

  it('tells other accounts to ask the server owner', async () => {
    const { page } = await render({ canManage: false, plugins: [] });
    const root = page.shadowRoot!;

    expect(root.querySelector('.status-title')?.textContent).toBe(
      'No plugins yet',
    );
    expect(root.querySelector('input[type=file]')).toBeNull();
  });

  it('says when the server has no plugin support', async () => {
    const { page } = await render(null);
    const root = page.shadowRoot!;

    expect(root.textContent).toContain('does not support plugins');
    expect(root.querySelector('input[type=file]')).toBeNull();
  });

  it('lists the plugins with their status, without their settings', async () => {
    const { page } = await render({
      canManage: true,
      plugins: [starter(false)],
    });
    const root = page.shadowRoot!;

    const row = root.querySelector<HTMLButtonElement>(
      '[data-plugin="starter"]',
    )!;
    expect(row.textContent).toContain('Starter');
    expect(row.textContent).toContain('Turned off on the server');
    expect(root.querySelector('input[name="starter-greeting"]')).toBeNull();
    expect(root.querySelector('input[role=switch]')).toBeNull();
  });

  it("opens a plugin's page with its switches and settings, and goes back", async () => {
    const { page } = await render({ canManage: true, plugins: [starter()] });
    const root = page.shadowRoot!;

    root.querySelector<HTMLButtonElement>('[data-plugin="starter"]')!.click();
    await settled(page);
    expect(root.querySelector('.page-header h3')?.textContent).toBe('Starter');
    expect(root.activeElement).toBe(root.querySelector('.back'));
    expect(root.querySelector('input[name="starter-greeting"]')).not.toBeNull();
    expect(root.querySelectorAll('input[role=switch]')).toHaveLength(2);
    expect(root.textContent).toContain('Remove');
    expect(root.querySelector('[data-plugin]')).toBeNull();

    root.querySelector<HTMLButtonElement>('.back')!.click();
    await settled(page);
    const row = root.querySelector('[data-plugin="starter"]');
    expect(row).not.toBeNull();
    expect(root.activeElement).toBe(row);
  });

  it("closes a plugin's page when the plugin is removed", async () => {
    const list: PluginList = { canManage: true, plugins: [starter()] };
    const { page, service } = await render(list);
    const root = page.shadowRoot!;
    root.querySelector<HTMLButtonElement>('[data-plugin="starter"]')!.click();
    await settled(page);

    list.plugins = [];
    await service.remove('starter');
    await settled(page);
    expect(root.querySelector('.page-header')).toBeNull();
    expect(root.querySelector('.status-title')?.textContent).toBe(
      'No plugins yet',
    );
  });
});
