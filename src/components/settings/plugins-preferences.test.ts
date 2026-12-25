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
const { SubpageEvent } = await import('./subpage-event');
type Subpage = import('./subpage-event').Subpage;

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
      jsmusicdb: '^4.7 || ^5.0',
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
    jsmusicdb: '^4.7 || ^5.0',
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

  it('groups the plugins by type, also those that are turned off', async () => {
    const plugin = (id: string, description: string, contributes = {}) => ({
      ...starter(false),
      manifest: {
        ...starter().manifest,
        id,
        name: id,
        description,
        contributes,
      },
    });
    const { page, service } = await render({
      canManage: true,
      plugins: [
        plugin('dusk', 'A skin after sunset'),
        { ...plugin('lyrics', 'Words'), enabled: true },
        plugin('waves', 'Moves', {
          nowPlayingVisualizers: [{ id: 'waves', title: 'Waves' }],
        }),
      ],
    });
    const groups = () =>
      [...page.shadowRoot!.querySelectorAll('.preferences-group')].flatMap(
        group => {
          const rows = [...group.querySelectorAll('[data-plugin]')];
          const title = group.querySelector('h3')?.textContent?.trim();
          return rows.length
            ? [[title, ...rows.map(row => row.getAttribute('data-plugin'))]]
            : [];
        },
      );
    expect(groups()).toEqual([
      ['Skins', 'dusk'],
      ['Visualizers', 'waves'],
      ['Other', 'lyrics'],
    ]);

    // once it runs, what it adds counts
    const lyrics = service.entry('lyrics')!;
    lyrics.status = 'active';
    vi.spyOn(service, 'skins').mockReturnValue([
      { entry: lyrics, item: { key: 'lyrics/lyrics', title: 'Lyrics' } },
    ] as unknown as ReturnType<typeof service.skins>);
    (page as unknown as { requestUpdate(): void }).requestUpdate();
    await settled(page);
    expect(groups()[0]).toEqual(['Skins', 'dusk', 'lyrics']);
  });

  it("opens a plugin's page as a sub-page, and goes back", async () => {
    const { page } = await render({ canManage: true, plugins: [starter()] });
    const root = page.shadowRoot!;
    const subpages: (Subpage | null)[] = [];
    page.addEventListener(SubpageEvent.eventName, event =>
      subpages.push(event.subpage),
    );

    root.querySelector<HTMLButtonElement>('[data-plugin="starter"]')!.click();
    await settled(page);
    expect(subpages).toHaveLength(1);
    expect(subpages[0]).toMatchObject({ title: 'Starter', depth: 1 });
    expect(page.hasAttribute('subpage')).toBe(true);
    expect(root.querySelector('input[name="starter-greeting"]')).not.toBeNull();
    expect(root.querySelectorAll('input[role=switch]')).toHaveLength(2);
    expect(root.textContent).toContain('Remove');
    expect(root.querySelector('[data-plugin]')).toBeNull();

    subpages[0]!.back();
    await settled(page);
    expect(subpages).toHaveLength(2);
    expect(subpages[1]).toBeNull();
    expect(page.hasAttribute('subpage')).toBe(false);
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

    expect(page.hasAttribute('subpage')).toBe(true);

    list.plugins = [];
    await service.remove('starter');
    await settled(page);
    expect(page.hasAttribute('subpage')).toBe(false);
    expect(root.querySelector('.status-title')?.textContent).toBe(
      'No plugins yet',
    );
  });
});
