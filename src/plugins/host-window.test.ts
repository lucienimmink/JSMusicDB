// @vitest-environment happy-dom
import { Window as PageWindow } from 'happy-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settingsService } from '../services/settings-service';
import { setDocumentStyles } from '../utils/document-styles';
import { moveWithStyles } from '../utils/window-styles';
import type { PluginManifest } from './api.js';
import { windowApi } from './host-window';

vi.mock('../utils/settings', async original => ({
  ...(await original<typeof import('../utils/settings')>()),
  getSettingByName: async () => true,
}));

const manifest = { id: 'demo', name: 'Demo' } as PluginManifest;

type View = Window & typeof globalThis;
const newWindow = () => new PageWindow() as unknown as View;

/** The windows the browser opened. */
let windows: View[];
let plugin: AbortController;

beforeEach(() => {
  windows = [];
  plugin = new AbortController();
  vi.stubGlobal('documentPictureInPicture', {
    requestWindow: vi.fn(async () => {
      const view = newWindow();
      view.close = vi.fn();
      windows.push(view);
      return view;
    }),
  });
});
afterEach(() => {
  plugin.abort();
  vi.unstubAllGlobals();
  setDocumentStyles('accent', undefined);
  delete document.documentElement.dataset.theme;
});

const text = (view: View) =>
  view.document.adoptedStyleSheets
    .flatMap(sheet => [...sheet.cssRules].map(rule => rule.cssText))
    .join('\n');

describe('host.floatingWindow', () => {
  it('is not there in a browser without such windows', async () => {
    vi.stubGlobal('documentPictureInPicture', undefined);
    const api = windowApi(manifest, plugin.signal);
    expect(api.available).toBe(false);
    await expect(api.open({ title: 'x', render() {} })).rejects.toThrow(
      'no floating windows',
    );
  });

  it('has the tooltip of the app', async () => {
    const api = windowApi(manifest, plugin.signal);
    await api.open({
      title: 'Small',
      render(container) {
        container.innerHTML = '<button title="Play"></button>';
      },
    });
    // it finds the title by itself, which needs a real browser
    expect(windows[0].document.querySelector('app-tooltip')).toBeTruthy();
  });

  it('renders in the window, in the look of the app', async () => {
    document.documentElement.dataset.theme = 'dark';
    setDocumentStyles('accent', ':root { --dynamic-accent: red; }');
    const api = windowApi(manifest, plugin.signal);
    expect(api.available).toBe(true);
    let inside: Document | undefined;
    await api.open({
      title: 'Small',
      render(container) {
        inside = container.ownerDocument;
        container.textContent = 'Hello';
      },
    });
    const [view] = windows;
    expect(inside).toBe(view.document);
    expect(view.document.title).toBe('Small');
    const root = view.document.querySelector('#content')!.shadowRoot!;
    expect(root.textContent).toBe('Hello');
    expect(view.document.documentElement.dataset.theme).toBe('dark');
    expect(text(view)).toContain('red');

    setDocumentStyles('accent', ':root { --dynamic-accent: blue; }');
    expect(text(view)).toContain('blue');
  });

  it("has the app's icon, for the taskbar", async () => {
    const link = document.createElement('link');
    link.rel = 'icon';
    link.href = 'https://music.example/icon.png';
    document.head.append(link);
    const api = windowApi(manifest, plugin.signal);
    await api.open({ title: 'Small', render() {} });
    link.remove();
    const icon =
      windows[0].document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    expect(icon?.href).toBe('https://music.example/icon.png');
  });

  it('says in its styles how large the user has the art', async () => {
    const api = windowApi(manifest, plugin.signal);
    await api.open({ title: 'Small', render() {} });
    const size = () =>
      windows[0].document.documentElement.style.getPropertyValue(
        '--now-playing-art',
      );
    await vi.waitFor(() => expect(size()).toBe('small'));
    settingsService.notifyChange({ setting: 'smallArt', value: false });
    expect(size()).toBe('large');
    settingsService.notifyChange({ setting: 'visual', value: true });
    expect(size()).toBe('large');
  });

  it('closes with the plugin, for another one, and by the user', async () => {
    const api = windowApi(manifest, plugin.signal);
    const first = await api.open({ title: 'One', render() {} });
    const second = await api.open({ title: 'Two', render() {} });
    expect(first.signal.aborted).toBe(true);
    windows[1].dispatchEvent(new windows[1].Event('pagehide'));
    expect(second.signal.aborted).toBe(true);
    const third = await api.open({ title: 'Three', render() {} });
    plugin.abort();
    expect(third.signal.aborted).toBe(true);
    expect(windows[2].close).toHaveBeenCalled();
  });

  it('says so when the plugin fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const api = windowApi(manifest, plugin.signal);
    await api.open({
      title: 'x',
      render() {
        throw new Error('no');
      },
    });
    const root = windows[0].document.querySelector('#content')!.shadowRoot!;
    expect(root.textContent).toBe('This could not be shown.');
  });
});

describe('moveWithStyles', () => {
  it('gives shadow roots copies of their styles in another window', () => {
    const view = newWindow();
    const element = document.createElement('div');
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('p { color: red; }');
    element.attachShadow({ mode: 'open' }).adoptedStyleSheets = [sheet];
    moveWithStyles(element, view.document.body);
    const [copy] = element.shadowRoot!.adoptedStyleSheets;
    expect(copy).not.toBe(sheet);
    expect(copy.cssRules[0].cssText).toContain('red');
  });
});
