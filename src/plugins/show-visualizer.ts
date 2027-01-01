import { playerService } from '../services/player-service';
import type { PluginService } from '../services/plugin-service';
import { settingsService } from '../services/settings-service';
import { telemetry } from '../services/telemetry';
import type { AudioTap } from '../utils/audio-tap';
import { documentStyleEvents } from '../utils/document-styles';
import { getSettingByName } from '../utils/settings';
import { moveWithStyles } from '../utils/window-styles';
import type { VisualizerRenderer } from './api.js';
import { createVisualizerView, type VisualizerView } from './visualizer';

const CLASS = 'plugin-visualizer';

/** A visualizer that draws, in an element that is not on a page yet. */
export interface RunningVisualizer {
  render: VisualizerRenderer;
  source: AudioTap | undefined;
  container: HTMLElement;
  controller: AbortController;
  view: VisualizerView;
  /** Resolves once its plugin has set it up, also when that failed. */
  ready: Promise<void>;
}

/** Has a plugin draw its visualizer, until the controller aborts. */
export const runVisualizer = (
  { key, render }: { key: string; render: VisualizerRenderer },
  source: AudioTap | undefined,
): RunningVisualizer => {
  const container = document.createElement('div');
  container.className = CLASS;
  container.ariaHidden = 'true';
  const controller = new AbortController();
  const { signal } = controller;
  const failed = (error: unknown) => {
    if (signal.aborted) return;
    controller.abort();
    container.replaceChildren();
    console.error(`Visualizer ${key} failed:`, error);
    telemetry.plugin(`Visualizer ${key} failed`, error);
  };
  const view = createVisualizerView(source, container, signal, failed);
  const ready = (async () => {
    try {
      const { signal, sampleRate, analyser, animate } = view;
      await render(container, { signal, sampleRate, analyser, animate });
    } catch (error) {
      failed(error);
    }
  })();
  return { render, source, container, controller, view, ready };
};

/** Whether an element is in a visualizer, through any shadow roots. */
const isInVisualizer = (element: Element): boolean => {
  if (element.closest(`.${CLASS}`)) return true;
  const root = element.getRootNode();
  return root instanceof ShadowRoot && isInVisualizer(root.host);
};

/**
 * Shows the visualizer the user chose in an element of a plugin, whichever
 * plugin it is of, also in a window of its own. It follows the choice and the
 * audio until the signal aborts.
 */
export const showVisualizer = async (
  service: PluginService,
  parent: HTMLElement,
  signal: AbortSignal,
) => {
  if (isInVisualizer(parent)) {
    throw new Error('A visualizer cannot show another one');
  }
  let choice = await getSettingByName('visualizer');
  if (signal.aborted) return;
  let running: RunningVisualizer | undefined;
  const clear = () => {
    running?.controller.abort();
    running?.container.remove();
    running = undefined;
  };
  const sync = () => {
    const item = service.visualizer(choice)?.item;
    const source = playerService.audioSource;
    // the same render function: still the same run of the same plugin
    if (item?.render === running?.render && source === running?.source) return;
    clear();
    if (!item?.render) return;
    const { key, render } = item;
    const next = runVisualizer({ key, render }, source);
    running = next;
    Object.assign(next.container.style, {
      height: '100%',
      overflow: 'hidden',
      containerType: 'size',
      pointerEvents: 'none',
    });
    // once it is set up: it sets its styles in the page, where it may
    void next.ready.then(() => {
      if (next.controller.signal.aborted) return;
      moveWithStyles(next.container, parent);
      next.view.moved();
    });
  };
  const options = { signal };
  service.on('change', sync, options);
  playerService.on('audio-source-change', sync, options);
  settingsService.on(
    'change',
    ({ setting, value }) => {
      if (setting !== 'visualizer') return;
      choice = String(value ?? '');
      sync();
    },
    options,
  );
  documentStyleEvents.addEventListener(
    'change',
    () => running?.view.restyle(),
    options,
  );
  const place = Symbol('visualizer');
  playerService.setVisualizing(true, place);
  signal.addEventListener(
    'abort',
    () => {
      playerService.setVisualizing(false, place);
      clear();
    },
    { once: true },
  );
  sync();
};
