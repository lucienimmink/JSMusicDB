// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PluginHost, PluginVisualizer } from '../../plugins/api.js';
import type { AudioTap } from '../../utils/audio-tap';

vi.mock('idb-keyval', () => ({
  createStore: () => async () => {},
  get: async () => undefined,
  set: async () => {},
  del: async () => {},
  delMany: async () => {},
  keys: async () => [],
}));
vi.mock('../musicdb', () => ({ default: Promise.resolve({}) }));
// another page of Preferences, which reads the collection
vi.mock('../settings/collection-preferences', () => ({}));

const { pluginContext, settingsContext } =
  await import('../../services/contexts');
const { PluginService } = await import('../../services/plugin-service');
const { settingsService } = await import('../../services/settings-service');
await import('./plugin-visualizer');

const manifest = (id: string) => ({
  id,
  name: `The ${id} plugin`,
  version: '1.0.0',
  description: '',
  jsmusicdb: '^4.7 || ^5.0',
  entry: 'index.js',
  contributes: { nowPlayingVisualizers: [{ id: 'vis', title: 'Waves' }] },
});

type Activate = (host: PluginHost) => void;

const serviceWith = (plugins: Record<string, Activate>) =>
  new PluginService({
    api: {
      server: async () => 'https://music.example',
      list: async () => ({
        canManage: true,
        plugins: Object.keys(plugins).map(id => ({
          manifest: manifest(id),
          enabled: true,
          installedAt: '2026-12-14T10:00:00.000Z',
          baseUrl: `/plugins/${id}/1.0.0/`,
        })),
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

/** A plugin that draws its text, and keeps what it got to draw with. */
const draws =
  (text: string, got: PluginVisualizer[] = []): Activate =>
  host =>
    host.nowPlayingVisualizers.define('vis', (container, visualizer) => {
      got.push(visualizer);
      container.append(text);
    });

const tick = () => new Promise(resolve => setTimeout(resolve));

const mount = async (service: InstanceType<typeof PluginService>) => {
  const root = document.createElement('div');
  new ContextProvider(root, { context: pluginContext, initialValue: service });
  const element = document.createElement('plugin-visualizer');
  root.append(element);
  document.body.append(root);
  const settled = async () => {
    await tick();
    await element.updateComplete;
  };
  await settled();
  return { element, settled, text: () => element.shadowRoot!.textContent };
};

/** The frames that were asked for; `frame` draws one. */
let frames: FrameRequestCallback[];
let now: number;
const frame = () => {
  now += 20;
  for (const callback of frames.splice(0)) callback(now);
};

/** An <audio> that the app plays, as far as a visualizer sees it. */
const fakeSource = () => {
  const media = Object.assign(new EventTarget(), { paused: true });
  const context = { sampleRate: 96000, state: 'running' };
  const connected = new Set<unknown>();
  return {
    media,
    context,
    connected,
    play() {
      media.paused = false;
      media.dispatchEvent(new Event('play'));
    },
    connect: (node: unknown) => void connected.add(node),
    disconnect: (node: unknown) => void connected.delete(node),
  };
};
const asSource = (source: ReturnType<typeof fakeSource>) =>
  source as unknown as AudioTap;

beforeEach(() => {
  frames = [];
  now = 1000;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
    frames.push(callback),
  );
  vi.stubGlobal('cancelAnimationFrame', () => void frames.splice(0));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly report: () => void) {}
      observe() {
        this.report();
      }
      disconnect() {}
    },
  );
  vi.stubGlobal(
    'AnalyserNode',
    class {
      constructor(
        _context: unknown,
        readonly options: { fftSize: number },
      ) {}
      getFloatFrequencyData(into: Float32Array) {
        into.fill(-30);
      }
      getFloatTimeDomainData(into: Float32Array) {
        into.fill(0.5);
      }
    },
  );
  const { prototype } = HTMLElement;
  vi.spyOn(prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(prototype, 'clientHeight', 'get').mockReturnValue(600);
});
afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('<plugin-visualizer>', () => {
  it('shows the chosen one, and else the first', async () => {
    const one: PluginVisualizer[] = [];
    const service = serviceWith({ one: draws('1', one), two: draws('2') });
    await service.refresh();
    await service.activateAll();
    const { element, settled, text } = await mount(service);
    expect(text()).toBe('1');

    element.choice = 'two/vis';
    await settled();
    expect(text()).toBe('2');
    expect(one[0].signal.aborted).toBe(true);

    element.choice = 'gone/vis';
    await settled();
    expect(text()).toBe('1');
    expect(one).toHaveLength(2);
  });

  it('waits for the chosen one while its plugin still loads', async () => {
    const service = serviceWith({ one: draws('1'), two: draws('2') });
    await service.refresh();
    const { element, settled, text } = await mount(service);
    element.choice = 'two/vis';
    await settled();
    expect(text()).toBe('');
    await service.activateAll();
    await settled();
    expect(text()).toBe('2');
  });

  it('stops with its plugin and with the page', async () => {
    const got: PluginVisualizer[] = [];
    const service = serviceWith({ one: draws('1', got) });
    await service.refresh();
    await service.activateAll();
    const { element, settled, text } = await mount(service);
    await service.setOnThisDevice('one', false);
    await settled();
    expect(got[0].signal.aborted).toBe(true);
    expect(text()).toBe('');
    await service.setOnThisDevice('one', true);
    await settled();
    expect(text()).toBe('1');
    element.remove();
    expect(got[1].signal.aborted).toBe(true);
  });

  it('shows nothing of one that fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const service = serviceWith({
      one: host =>
        host.nowPlayingVisualizers.define('vis', async container => {
          container.append('half');
          throw new Error('no');
        }),
    });
    await service.refresh();
    await service.activateAll();
    const { text } = await mount(service);
    expect(text()).toBe('');
    expect(error).toHaveBeenCalledOnce();
  });

  it('only takes one that is in the manifest', async () => {
    let error: unknown;
    const service = serviceWith({
      one: host => {
        try {
          host.nowPlayingVisualizers.define('other', () => {});
        } catch (thrown) {
          error = thrown;
        }
      },
    });
    await service.refresh();
    await service.activateAll();
    expect(String(error)).toContain('not in contributes.nowPlayingVisualizers');
  });
});

describe('what a visualizer draws with', () => {
  const open = async (source?: ReturnType<typeof fakeSource>) => {
    const got: PluginVisualizer[] = [];
    const service = serviceWith({ one: draws('1', got) });
    await service.refresh();
    await service.activateAll();
    const mounted = await mount(service);
    if (source) {
      mounted.element.source = asSource(source);
      await mounted.settled();
    }
    return { ...mounted, got, visualizer: got.at(-1)! };
  };

  it('is silent until something played', async () => {
    const { visualizer } = await open();
    const analyser = visualizer.analyser({ fftSize: 64 });
    expect(visualizer.sampleRate).toBe(44100);
    expect(analyser.frequencies()).toHaveLength(32);
    expect(analyser.frequencies()[0]).toBe(-Infinity);
    expect(analyser.samples()).toHaveLength(64);
    expect(analyser.samples()[0]).toBe(0);
  });

  it('is the sound, and starts again with another source', async () => {
    const source = fakeSource();
    const { element, got, settled, visualizer } = await open(source);
    const analyser = visualizer.analyser();
    expect(visualizer.sampleRate).toBe(96000);
    expect(analyser.frequencies()[0]).toBe(-30);
    expect(analyser.samples()[0]).toBe(0.5);
    expect(source.connected.size).toBe(1);

    element.source = asSource(fakeSource());
    await settled();
    expect(visualizer.signal.aborted).toBe(true);
    expect(source.connected.size).toBe(0);
    expect(got.at(-1)).not.toBe(visualizer);
  });

  it('gets frames while it plays, and until it is at rest', async () => {
    const source = fakeSource();
    const { visualizer } = await open(source);
    let moving = false;
    const draw = vi.fn(() => moving);
    const style = vi.fn();
    visualizer.animate({ style, draw });
    frame();
    expect(draw).toHaveBeenCalledTimes(1);
    expect(frames).toHaveLength(0);

    source.play();
    frame();
    frame();
    expect(draw).toHaveBeenCalledTimes(3);
    expect(style).toHaveBeenCalledTimes(1);

    source.media.paused = true;
    moving = true;
    frame();
    expect(frames).toHaveLength(1);
    moving = false;
    frame();
    expect(frames).toHaveLength(0);
  });

  it('draws at most 60 times a second', async () => {
    const source = fakeSource();
    const { visualizer } = await open(source);
    const draw = vi.fn(() => true);
    visualizer.animate({ draw });
    source.play();
    // a second on a screen of 240 Hz
    for (let i = 0; i < 240; i++) {
      now += 1000 / 240;
      for (const callback of frames.splice(0)) callback(now);
    }
    expect(draw.mock.calls.length).toBeGreaterThan(55);
    expect(draw.mock.calls.length).toBeLessThan(63);
  });

  it('gets its style again when the colours change', async () => {
    const { element, visualizer } = await open();
    const style = vi.fn();
    visualizer.animate({ style, draw: () => false });
    frame();
    element.dispatchEvent(new Event('transitionend'));
    frame();
    expect(style).toHaveBeenCalledTimes(2);
  });

  it('is taken away when a frame fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { text, visualizer } = await open();
    visualizer.animate({
      draw: () => {
        throw new Error('no');
      },
    });
    frame();
    expect(error).toHaveBeenCalledOnce();
    expect(visualizer.signal.aborted).toBe(true);
    expect(text()).toBe('');
    expect(frames).toHaveLength(0);
  });
});

describe('choosing one in Preferences', () => {
  const open = async (plugins: Record<string, Activate>) => {
    const { PreferencesDialog } = await import('../settings/settings');
    const service = serviceWith(plugins);
    await service.refresh();
    await service.activateAll();
    const root = document.createElement('div');
    new ContextProvider(root, {
      context: pluginContext,
      initialValue: service,
    });
    new ContextProvider(root, {
      context: settingsContext,
      initialValue: settingsService,
    });
    document.body.append(root);
    const preferences = new PreferencesDialog();
    root.append(preferences);
    await preferences.show('appearance');
    const find = <T extends Element>(selector: string) =>
      preferences.shadowRoot!.querySelector<T>(selector);
    await vi.waitFor(() => expect(find('[name="visual"]')).toBeTruthy());
    return {
      visual: () => find<HTMLInputElement>('[name="visual"]')!,
      select: () => find<HTMLSelectElement>('select[name="visualizer"]'),
      text: () => preferences.shadowRoot!.textContent!,
    };
  };

  it('is only there with more than one', async () => {
    const { select } = await open({ one: draws('1') });
    expect(select()).toBeNull();
  });

  it('lists them, with the plugin when a title is shared', async () => {
    const { select } = await open({ one: draws('1'), two: draws('2') });
    const options = [...select()!.querySelectorAll('option')];
    expect(options.map(option => option.textContent!.trim())).toEqual([
      'Waves (The one plugin)',
      'Waves (The two plugin)',
    ]);
    expect(select()!.value).toBe('one/vis');
    const set = vi.spyOn(settingsService, 'set').mockResolvedValue();
    select()!.value = 'two/vis';
    select()!.dispatchEvent(new Event('change', { bubbles: true }));
    expect(set.mock.lastCall?.slice(0, 2)).toEqual(['visualizer', 'two/vis']);
  });

  it('says that it needs a plugin when there is none', async () => {
    const { select, text, visual } = await open({});
    expect(select()).toBeNull();
    expect(visual().disabled).toBe(true);
    expect(text()).toContain('Needs a visualizer plugin');
  });
});

describe('host.nowPlayingVisualizers.show', () => {
  /** A plugin that shows the chosen visualizer, and where it does. */
  const shows =
    (place: HTMLElement, own?: AbortSignal): Activate =>
    async host => {
      host.nowPlayingVisualizers.define('vis', () => {});
      await host.nowPlayingVisualizers.show(place, { signal: own });
    };

  it('draws the chosen one of another plugin, until it aborts', async () => {
    const { playerService } = await import('../../services/player-service');
    const place = document.createElement('div');
    document.body.append(place);
    const own = new AbortController();
    const got: PluginVisualizer[] = [];
    const service = serviceWith({
      waves: draws('Waves', got),
      small: shows(place, own.signal),
    });
    await service.refresh();
    await service.activateAll();
    await tick();
    await tick();
    expect(place.textContent).toBe('Waves');
    expect(playerService.visualizingApart).toBe(true);

    own.abort();
    expect(place.textContent).toBe('');
    expect(got.at(-1)!.signal.aborted).toBe(true);
    expect(playerService.visualizing).toBe(false);
  });

  it('goes with the plugin that shows it', async () => {
    const place = document.createElement('div');
    document.body.append(place);
    const service = serviceWith({
      waves: draws('Waves'),
      small: shows(place),
    });
    await service.refresh();
    await service.activateAll();
    await tick();
    await tick();
    expect(place.textContent).toBe('Waves');
    await service.deactivate('small');
    expect(place.textContent).toBe('');
  });

  it('is refused inside a visualizer', async () => {
    const outer = document.createElement('div');
    outer.className = 'plugin-visualizer';
    const inner = document.createElement('div');
    outer.attachShadow({ mode: 'open' }).append(inner);
    const { showVisualizer } = await import('../../plugins/show-visualizer');
    await expect(
      showVisualizer(serviceWith({}), inner, new AbortController().signal),
    ).rejects.toThrow('cannot show another');
  });
});
