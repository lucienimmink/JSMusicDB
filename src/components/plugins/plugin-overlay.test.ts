// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PluginHost } from '../../plugins/api.js';
import type { PluginOverlay } from './plugin-overlay';

const db = vi.hoisted(() => new Map<string, unknown>());
vi.mock('idb-keyval', () => ({
  createStore: () => ({}),
  get: async (key: string) => db.get(key),
  set: async (key: string, value: unknown) => void db.set(key, value),
  del: async () => {},
  delMany: async () => {},
  keys: async () => [],
}));
vi.mock('../musicdb', () => ({ default: Promise.resolve({}) }));

const { navigationContext, pluginContext } =
  await import('../../services/contexts');
const { PluginService } = await import('../../services/plugin-service');
await import('./plugin-overlay');
await import('./plugin-overlay-buttons');

const plugin = (id: string) => ({
  manifest: {
    id,
    name: id,
    version: '1.0.0',
    description: '',
    jsmusicdb: '^4.7 || ^5.0',
    entry: 'index.js',
    contributes: { nowPlayingOverlays: [{ id: 'over', title: `Show ${id}` }] },
  },
  enabled: true,
  installedAt: '2026-12-14T10:00:00.000Z',
  baseUrl: `/plugins/${id}/1.0.0/`,
});

type Activate = (host: PluginHost) => void;

/** Now playing's overlay and buttons over plugins, through the real host. */
const open = async (plugins: Record<string, Activate>) => {
  const service = new PluginService({
    api: {
      server: async () => 'https://music.example',
      list: async () => ({
        canManage: true,
        plugins: Object.keys(plugins).map(plugin),
      }),
      install: vi.fn(),
      setEnabled: vi.fn(),
      remove: vi.fn(),
    },
    whenIdle: () => {},
    importModule: async url => ({
      activate: plugins[/plugins\/([^/]+)/.exec(url)![1]],
    }),
  });
  const navigate = vi.fn();
  const root = document.createElement('div');
  new ContextProvider(root, { context: pluginContext, initialValue: service });
  new ContextProvider(root, {
    context: navigationContext,
    initialValue: { navigate } as never,
  });
  root.innerHTML = `<plugin-overlay></plugin-overlay>
    <plugin-overlay on-top></plugin-overlay>
    <plugin-overlay-buttons></plugin-overlay-buttons>`;
  document.body.append(root);
  const bar = document.createElement('plugin-overlay-buttons');
  bar.player = true;
  root.append(bar);
  await service.refresh();
  await service.activateAll();
  const overlay = root.querySelector('plugin-overlay')!;
  const onTop = root.querySelector<PluginOverlay>('plugin-overlay[on-top]')!;
  const buttons = root.querySelector('plugin-overlay-buttons')!;
  const settled = async () => {
    await new Promise(resolve => setTimeout(resolve));
    await Promise.all([
      overlay.updateComplete,
      onTop.updateComplete,
      buttons.updateComplete,
      bar.updateComplete,
    ]);
  };
  await settled();
  return {
    service,
    root,
    overlay,
    onTop,
    bar,
    navigate,
    settled,
    button: (id: string) =>
      buttons.querySelector<HTMLButtonElement>(`[data-overlay="${id}/over"]`)!,
    text: () => overlay.shadowRoot!.textContent!.trim(),
  };
};

/** A plugin that draws its text, and keeps the signals it got. */
const draws = (text: string, signals: AbortSignal[] = []): Activate => {
  return host =>
    host.nowPlayingOverlays.define('over', (container, signal) => {
      signals.push(signal);
      container.append(text);
    });
};

const escape = (target: EventTarget = document.body) =>
  target.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      composed: true,
      cancelable: true,
    }),
  );

describe('<plugin-overlay>', () => {
  afterEach(() => {
    document.body.replaceChildren();
    db.clear();
    vi.restoreAllMocks();
  });

  it('shows and hides with its button, and draws again each time', async () => {
    const signals: AbortSignal[] = [];
    const { button, overlay, settled, text } = await open({
      lyrics: draws('la la', signals),
    });
    expect(button('lyrics').getAttribute('aria-pressed')).toBe('false');
    expect(overlay.hasAttribute('open')).toBe(false);
    expect(signals).toHaveLength(0);

    button('lyrics').click();
    await settled();
    expect(button('lyrics').getAttribute('aria-pressed')).toBe('true');
    expect(button('lyrics').classList).toContain('active');
    expect(text()).toBe('la la');

    button('lyrics').click();
    await settled();
    expect(overlay.hasAttribute('open')).toBe(false);
    expect(signals[0].aborted).toBe(true);

    button('lyrics').click();
    await settled();
    expect(text()).toBe('la la');
    expect(signals).toHaveLength(2);
  });

  it('keeps its shape while the next thing loads', async () => {
    const view = document.createElement('p');
    view.dataset.message = 'loading';
    const { button, overlay, settled } = await open({
      lyrics: host =>
        host.nowPlayingOverlays.define('over', container => {
          container.append(view);
        }),
    });
    button('lyrics').click();
    await settled();
    const classes =
      overlay.shadowRoot!.querySelector('.plugin-overlay')!.classList;
    // nothing before it: as a message, which waits to show
    expect([...classes]).toEqual(expect.arrayContaining(['first', 'message']));

    delete view.dataset.message;
    await settled();
    expect(classes.contains('first')).toBe(false);
    expect(classes.contains('message')).toBe(false);
    // the next track
    view.dataset.message = 'loading';
    await settled();
    expect(classes.contains('message')).toBe(false);
    // no lyrics for that one, and then another track
    view.dataset.message = '';
    await settled();
    expect(classes.contains('message')).toBe(true);
    view.dataset.message = 'loading';
    await settled();
    expect(classes.contains('message')).toBe(true);
    expect(classes.contains('first')).toBe(false);
  });

  it('is remembered on the device', async () => {
    const first = await open({ lyrics: draws('la la') });
    first.button('lyrics').click();
    await first.settled();
    document.body.replaceChildren();

    const second = await open({ lyrics: draws('la la') });
    expect(second.text()).toBe('la la');
    expect(second.button('lyrics').getAttribute('aria-pressed')).toBe('true');
  });

  it('shows one at a time', async () => {
    const signals: AbortSignal[] = [];
    const { button, settled, text } = await open({
      lyrics: draws('la la', signals),
      credits: draws('by someone'),
    });
    button('lyrics').click();
    await settled();
    button('credits').click();
    await settled();
    expect(text()).toBe('by someone');
    expect(signals[0].aborted).toBe(true);
    expect(button('lyrics').getAttribute('aria-pressed')).toBe('false');
  });

  it('closes on Escape, but not when that is for something else', async () => {
    const { button, overlay, root, settled } = await open({
      lyrics: draws('la la'),
    });
    button('lyrics').click();
    await settled();

    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    const input = document.createElement('input');
    root.append(dialog, input);
    escape(dialog);
    escape(input);
    await settled();
    expect(overlay.hasAttribute('open')).toBe(true);

    escape();
    await settled();
    expect(overlay.hasAttribute('open')).toBe(false);
  });

  it('gives the focus back to the button', async () => {
    const { button, overlay, settled } = await open({ lyrics: draws('la') });
    button('lyrics').click();
    await settled();
    const focus = vi.spyOn(button('lyrics'), 'focus');
    escape(overlay.shadowRoot!.querySelector('.plugin-overlay')!);
    expect(focus).toHaveBeenCalledOnce();
  });

  it('closes when the page goes and when the plugin stops', async () => {
    const signals: AbortSignal[] = [];
    const { button, overlay, root, service, settled } = await open({
      lyrics: draws('la la', signals),
    });
    button('lyrics').click();
    await settled();
    overlay.remove();
    expect(signals[0].aborted).toBe(true);

    root.prepend(overlay);
    await settled();
    expect(signals).toHaveLength(2);
    await service.setOnThisDevice('lyrics', false);
    await settled();
    expect(signals[1].aborted).toBe(true);
    expect(overlay.hasAttribute('open')).toBe(false);
    expect(button('lyrics')).toBeNull();

    // it was open, so it is again once the plugin is back
    await service.setOnThisDevice('lyrics', true);
    await settled();
    expect(overlay.hasAttribute('open')).toBe(true);
  });

  it('opens a small one over another, and closes that one first', async () => {
    const { button, onTop, overlay, service, settled, text } = await open({
      lyrics: draws('la la'),
      volume: host =>
        host.nowPlayingOverlays.define(
          'over',
          container => container.append('50%'),
          { onTop: true },
        ),
    });
    button('lyrics').click();
    button('volume').click();
    await settled();
    expect(text()).toBe('la la');
    const panel = onTop.shadowRoot!.querySelector('.plugin-overlay')!;
    expect(panel.textContent).toBe('50%');
    expect(panel.classList).toContain('message');
    expect(button('lyrics').getAttribute('aria-pressed')).toBe('true');
    expect(button('volume').getAttribute('aria-pressed')).toBe('true');
    expect(db.get('overlay')).toBe('lyrics/over');
    expect(db.get('overlay-on-top')).toBe('volume/over');

    escape();
    await settled();
    expect(service.openOverlay(true)).toBeUndefined();
    expect(onTop.hasAttribute('open')).toBe(false);
    expect(overlay.hasAttribute('open')).toBe(true);
    escape();
    await settled();
    expect(overlay.hasAttribute('open')).toBe(false);
  });

  it('hides with its buttons', async () => {
    let host: PluginHost | undefined;
    const { bar, button, overlay, settled } = await open({
      lyrics: h => {
        host = h;
        draws('la la')(h);
      },
    });
    button('lyrics').click();
    host!.nowPlayingOverlays.setHidden('over', true);
    await settled();
    expect(button('lyrics')).toBeNull();
    expect(bar.querySelector('button')).toBeNull();
    expect(overlay.hasAttribute('open')).toBe(false);
  });

  it('says so when the plugin fails to draw', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { button, settled, text } = await open({
      lyrics: host =>
        host.nowPlayingOverlays.define('over', () => {
          throw new Error('no');
        }),
    });
    button('lyrics').click();
    await settled();
    expect(text()).toBe('Show lyrics could not be shown.');
  });

  it('opens Now playing with it from the player bar', async () => {
    const { bar, navigate, service, settled } = await open({
      lyrics: draws('la la'),
    });
    const button = bar.querySelector('button')!;
    expect(button.hasAttribute('aria-pressed')).toBe(false);
    button.click();
    button.click();
    await settled();
    expect(service.openOverlay()?.item.key).toBe('lyrics/over');
    expect(navigate).toHaveBeenCalledWith('/playing');
  });

  it('opens a small one at its button on the player bar', async () => {
    const signals: AbortSignal[] = [];
    const { bar, navigate, service, settled } = await open({
      volume: host =>
        host.nowPlayingOverlays.define(
          'over',
          (container, signal) => {
            signals.push(signal);
            container.append('slider');
          },
          { onTop: true },
        ),
    });
    const button = bar.querySelector('button')!;
    const popover = bar.querySelector('plugin-popover')!;
    expect(button.getAttribute('popovertarget')).toBe(popover.id);
    expect(popover.hasAttribute('popover')).toBe(true);
    const toggle = async (newState: string) => {
      popover.dispatchEvent(
        Object.assign(new Event('beforetoggle'), { newState }),
      );
      await popover.updateComplete;
    };
    expect(signals).toHaveLength(0);
    await toggle('open');
    expect(popover.shadowRoot!.textContent).toContain('slider');
    await toggle('closed');
    expect(signals[0].aborted).toBe(true);
    expect(popover.shadowRoot!.textContent).not.toContain('slider');

    // the plugin stops while it is open
    await toggle('open');
    await service.setOnThisDevice('volume', false);
    await settled();
    expect(signals).toHaveLength(2);
    expect(signals[1].aborted).toBe(true);
    expect(bar.querySelector('plugin-popover')).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
    expect(service.openOverlay(true)).toBeUndefined();
  });

  it('only takes an overlay that is in the manifest', async () => {
    let error: unknown;
    await open({
      lyrics: host => {
        try {
          host.nowPlayingOverlays.define('other', () => {});
        } catch (thrown) {
          error = thrown;
        }
      },
    });
    expect(String(error)).toContain('not in contributes.nowPlayingOverlays');
  });
});
