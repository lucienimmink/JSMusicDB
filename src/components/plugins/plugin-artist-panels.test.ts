// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, expect, it, vi } from 'vitest';
import type { PluginArtist, PluginArtistPanel } from '../../plugins/api.js';
import type { PluginService } from '../../services/plugin-service';

vi.mock('../../services/telemetry', () => ({ telemetry: { plugin: vi.fn() } }));

const { pluginContext } = await import('../../services/contexts');
const { PluginArtistPanels } = await import('./plugin-artist-panels');

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const artist = (name: string): PluginArtist => ({
  name,
  albums: 1,
  path: `/${name}`,
});

const mount = async (...panels: PluginArtistPanel[]) => {
  let changed = () => {};
  const root = document.createElement('div');
  new ContextProvider(root, {
    context: pluginContext,
    initialValue: {
      artistPanels: () =>
        panels.map((panel, i) => ({ item: { key: `p/${i}`, panel } })),
      on: (_type: string, listener: () => void) => (changed = listener),
    } as unknown as PluginService,
  });
  document.body.append(root);
  const element = new PluginArtistPanels();
  element.artist = artist('Faun');
  root.append(element);
  const settle = async () => {
    await new Promise(resolve => setTimeout(resolve));
    await element.updateComplete;
  };
  await settle();
  return {
    element,
    settle,
    change: () => changed(),
    texts: () =>
      [...element.shadowRoot!.querySelectorAll('.plugin-panel')].map(
        ({ textContent }) => textContent,
      ),
  };
};

it('draws a panel once for each artist', async () => {
  const signals: AbortSignal[] = [];
  const render = vi.fn(
    (container: HTMLElement, signal: AbortSignal, { name }: PluginArtist) => {
      signals.push(signal);
      container.append(name);
    },
  );
  const { element, settle, change, texts } = await mount({
    title: 'New',
    render,
  });
  expect(texts()).toEqual(['Faun']);
  expect(element.shadowRoot!.querySelector('h2')?.textContent).toBe('New');
  change();
  element.artist = artist('Faun');
  await settle();
  expect(render).toHaveBeenCalledTimes(1);
  element.artist = artist('Epica');
  await settle();
  expect(texts()).toEqual(['Epica']);
  expect(signals.map(({ aborted }) => aborted)).toEqual([true, false]);
  element.remove();
  expect(signals[1].aborted).toBe(true);
});

it('leaves the others when one fails', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { texts } = await mount(
    {
      title: 'Broken',
      render: container => {
        container.append('half');
        throw new Error('no');
      },
    },
    { title: 'Good', render: container => container.append('good') },
  );
  expect(texts()).toEqual(['', 'good']);
});
