import { css, LitElement, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { VisualizerRenderer } from '../../plugins/api.js';
import {
  createVisualizerView,
  type VisualizerView,
} from '../../plugins/visualizer';
import { pluginContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import { telemetry } from '../../services/telemetry';
import type { AudioTap } from '../../utils/audio-tap';

interface Shown {
  render: VisualizerRenderer;
  source: AudioTap | undefined;
  container: HTMLElement;
  controller: AbortController;
  view: VisualizerView;
}

/**
 * The chosen visualizer of the `nowPlayingVisualizers` extension point, behind
 * the art on Now playing. Its plugin renders into it once each time it shows,
 * and again when the audio comes from another source, as for a track at
 * another sample rate. The page gives it its place, and says with
 * --visualizer-art and --visualizer-bottom what lies over it.
 */
@customElement('plugin-visualizer')
export class PluginVisualizerElement extends LitElement {
  /** The key of the visualizer to show: see PluginService.visualizer(). */
  @property()
  choice = '';
  @property({ attribute: false })
  source: AudioTap | undefined;
  @state()
  private shown: Shown | undefined;

  static styles = css`
    :host {
      display: block;
      pointer-events: none;
      /* the colours have a transition, so that this hears when they change */
      accent-color: var(--primary);
      color: var(--text-color);
      transition:
        accent-color 1ms,
        color 1ms;
    }
    .plugin-visualizer {
      height: 100%;
      overflow: hidden;
      /* a visualizer measures itself in cqw and cqh */
      container-type: size;
    }
  `;

  private readonly plugins = new ServiceConsumer(
    this,
    pluginContext,
    (plugins, signal) => {
      this.sync();
      plugins.on('change', () => this.sync(), { signal });
    },
  );

  constructor() {
    super();
    this.addEventListener('transitionend', event => {
      if (event.target === this) this.shown?.view.restyle();
    });
  }
  connectedCallback() {
    super.connectedCallback();
    this.sync();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.clear();
  }
  protected willUpdate() {
    this.sync();
  }

  private clear() {
    this.shown?.controller.abort();
    this.shown = undefined;
  }

  private sync() {
    if (!this.isConnected) return;
    const item = this.plugins.value?.visualizer(this.choice)?.item;
    const { shown, source } = this;
    // the same render function: still the same run of the same plugin
    if (item?.render === shown?.render && source === shown?.source) return;
    this.clear();
    if (!item?.render) return;
    const { key, render } = item;
    const container = document.createElement('div');
    container.className = 'plugin-visualizer';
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
    this.shown = { render, source, container, controller, view };
    void (async () => {
      try {
        const { signal, sampleRate, analyser, animate } = view;
        await render(container, { signal, sampleRate, analyser, animate });
      } catch (error) {
        failed(error);
      }
    })();
  }

  render() {
    return this.shown?.container ?? nothing;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'plugin-visualizer': PluginVisualizerElement;
  }
}
