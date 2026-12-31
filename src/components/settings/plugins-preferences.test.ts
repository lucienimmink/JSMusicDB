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
type ToastEvent = import('../toast/toast-event').ToastEvent;
type Subpage = import('./subpage-event').Subpage;

class TestRoot extends HTMLElement {}
customElements.define('plugins-preferences-test-root', TestRoot);

const zip = () =>
  new File(['PK'], 'starter-1.0.0.zip', { type: 'application/zip' });

/** A zip with only an uncompressed plugin.json. */
const pluginZip = (id: string, version: string) => {
  const name = new TextEncoder().encode('plugin.json');
  const data = new TextEncoder().encode(
    JSON.stringify({ id, name: id, version }),
  );
  const local = new DataView(new ArrayBuffer(30));
  local.setUint32(0, 0x04034b50, true);
  local.setUint16(26, name.length, true);
  const entry = new DataView(new ArrayBuffer(46));
  entry.setUint32(0, 0x02014b50, true);
  entry.setUint32(20, data.length, true);
  entry.setUint16(28, name.length, true);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint32(12, 46 + name.length, true);
  end.setUint32(16, 30 + name.length + data.length, true);
  return new File(
    [local, name, data, entry, name, end],
    `${id}-${version}.zip`,
  );
};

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
          subtitle: 'With {name} in it',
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
  it.each([
    [true, true],
    [false, false],
  ])('asks for the icon of a plugin that is on: %s', async (enabled, asked) => {
    const plugin = starter(enabled);
    const { page } = await render({
      canManage: true,
      plugins: [
        { ...plugin, manifest: { ...plugin.manifest, icon: 'icon.svg' } },
      ],
    });
    const row = page.shadowRoot!.querySelector('[data-plugin="starter"]')!;
    expect(row.innerHTML.includes('/plugins/starter/1.0.0/icon.svg')).toBe(
      asked,
    );
  });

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

  describe('from a folder', () => {
    const choose = (page: Element, files: File[]) => {
      const input = page.shadowRoot!.querySelector<HTMLInputElement>(
        'input[webkitdirectory]',
      )!;
      Object.defineProperty(input, 'files', { value: files });
      input.dispatchEvent(new Event('change'));
    };
    const toasted = (page: Element) =>
      new Promise<string>(resolve =>
        page.addEventListener(
          'show-toast',
          event => resolve((event as ToastEvent).title),
          {
            once: true,
          },
        ),
      );
    const answer = async (label: string) => {
      const button = await vi.waitFor(() => {
        const found = [
          ...(document
            .querySelector('alert-dialog')
            ?.shadowRoot?.querySelectorAll('button') ?? []),
        ].find(({ textContent }) => textContent?.trim() === label);
        expect(found).toBeTruthy();
        return found!;
      });
      button.click();
    };

    it('updates to the newest version and leaves other files alone', async () => {
      const { page, install } = await render({
        canManage: true,
        plugins: [starter()],
      });
      const newest = pluginZip('starter', '1.10.0');
      const message = toasted(page);
      choose(page, [
        pluginZip('starter', '1.9.0'),
        newest,
        new File(['PK'], 'photos.zip'),
        new File(['text'], 'README.md'),
      ]);
      expect(await message).toBe('starter updated');
      expect(install).toHaveBeenCalledTimes(1);
      expect(install).toHaveBeenCalledWith('https://music.example', newest);
    });

    it.each(['1.0.0', '0.9.0'])('skips version %s', async version => {
      const { page, install } = await render({
        canManage: true,
        plugins: [starter()],
      });
      const message = toasted(page);
      choose(page, [pluginZip('starter', version)]);
      expect(await message).toBe('The installed plugins are up to date');
      expect(install).not.toHaveBeenCalled();
    });

    it.each([
      ['Cancel', 1, 'starter updated'],
      ['Install', 2, 'starter updated, other installed'],
    ])('asks about new plugins: %s', async (label, times, text) => {
      const { page, install } = await render({
        canManage: true,
        plugins: [starter()],
      });
      const message = toasted(page);
      choose(page, [
        pluginZip('starter', '1.1.0'),
        pluginZip('other', '1.0.0'),
      ]);
      await answer(label);
      expect(await message).toBe(text);
      expect(install).toHaveBeenCalledTimes(times);
    });

    it('goes on after one that fails, and says which', async () => {
      const { page, install } = await render({
        canManage: true,
        plugins: [
          starter(),
          { ...starter(), manifest: { ...starter().manifest, id: 'another' } },
        ],
      });
      vi.spyOn(console, 'error').mockImplementation(() => {});
      install.mockRejectedValueOnce(new Error('offline'));
      const message = toasted(page);
      choose(page, [
        pluginZip('another', '1.1.0'),
        pluginZip('starter', '1.1.0'),
      ]);
      expect(await message).toBe('starter updated');
      await settled(page);
      expect(
        page.shadowRoot!.querySelector('.problems')?.textContent?.trim(),
      ).toBe('another: The plugin was not installed');
    });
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
      ['Skins (1)', 'dusk'],
      ['Visualizers (1)', 'waves'],
      ['Other (1)', 'lyrics'],
    ]);

    // once it runs, what it adds counts
    const lyrics = service.entry('lyrics')!;
    lyrics.status = 'active';
    vi.spyOn(service, 'skins').mockReturnValue([
      { entry: lyrics, item: { key: 'lyrics/lyrics', title: 'Lyrics' } },
    ] as unknown as ReturnType<typeof service.skins>);
    (page as unknown as { requestUpdate(): void }).requestUpdate();
    await settled(page);
    expect(groups()[0]).toEqual(['Skins (2)', 'dusk', 'lyrics']);

    // closed at first; one that is opened stays so behind a plugin's page
    const open = () =>
      [...page.shadowRoot!.querySelectorAll('details')].map(({ open }) => open);
    expect(open()).toEqual([false, false]);
    const [skins] = page.shadowRoot!.querySelectorAll('details');
    skins.open = true;
    skins.dispatchEvent(new Event('toggle'));
    let back = () => {};
    page.addEventListener(SubpageEvent.eventName, event => {
      if (event.subpage) back = event.subpage.back;
    });
    skins.querySelector<HTMLButtonElement>('[data-plugin="dusk"]')!.click();
    await settled(page);
    expect(open()).toEqual([]);
    back();
    await settled(page);
    expect(open()).toEqual([true, false]);
  });

  it('groups plugins by where they show and what they may do', async () => {
    const plugin = (id: string, manifest: object) => {
      const base = starter();
      return { ...base, manifest: { ...base.manifest, id, ...manifest } };
    };
    const at = (point: string) => ({
      contributes: { [point]: [{ id: 'x', title: 'X' }] },
    });
    const { page } = await render({
      canManage: true,
      plugins: [
        plugin('timer', at('nowPlayingActions')),
        plugin('radio', {
          ...at('trackActions'),
          permissions: ['queue:provide'],
        }),
        plugin('history', {
          ...at('pages'),
          permissions: ['accounts:read', 'library:read'],
        }),
        plugin('hook', { description: 'Sends every scrobble' }),
        plugin('cover', { permissions: ['art:provide'] }),
        plugin('check', { ...at('pages'), permissions: ['library:read'] }),
        plugin('misc', {}),
      ],
    });
    const groups = [...page.shadowRoot!.querySelectorAll('details')].map(
      group => [
        group.querySelector('h3')!.textContent!.trim(),
        ...[...group.querySelectorAll('[data-plugin]')].map(row =>
          row.getAttribute('data-plugin'),
        ),
      ],
    );
    expect(groups).toEqual([
      ['Now playing and sound (1)', 'timer'],
      ['Playlists and queue (1)', 'radio'],
      ['Listening history (2)', 'history', 'hook'],
      ['Collection and album art (2)', 'cover', 'check'],
      ['Other (1)', 'misc'],
    ]);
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
    // with what to fill in below it
    expect(root.querySelector('#starter-greeting-hint')?.textContent).toBe(
      'With {name} in it',
    );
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
