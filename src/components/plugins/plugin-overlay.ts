import { css, html, LitElement, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { pluginContext } from '../../services/contexts';
import type { PluginService } from '../../services/plugin-service';
import { ServiceConsumer } from '../../services/service-consumer';
import boxedList from '../../styles/boxed-list';
import buttons from '../../styles/buttons';
import smallMuted from '../../styles/small-muted';
import type { PanelRenderer } from '../../plugins/api.js';

interface Shown {
  key: string;
  title: string;
  render: PanelRenderer;
  container: HTMLElement;
  controller: AbortController;
}

/** Where Escape has something else to close or clear first. */
const OWN_ESCAPE = 'dialog[open], [popover], input, textarea, select';

/**
 * The open overlay of the `nowPlayingOverlays` extension point, over the art
 * on Now playing. Its plugin renders into it once each time it opens; its
 * signal aborts when it closes, the page goes or the plugin stops. Escape
 * closes it. Swipes and clicks on it are its own: they neither change the
 * track nor open the large art.
 */
@customElement('plugin-overlay')
export class PluginOverlay extends LitElement {
  @state()
  private shown: Shown | undefined;
  @state()
  private failed = false;
  private listeners: AbortController | undefined;

  static styles = [
    buttons,
    boxedList,
    smallMuted,
    css`
      :host {
        display: none;
      }
      :host([open]) {
        display: block;
      }
      .plugin-overlay {
        box-sizing: border-box;
        height: 100%;
        overflow-y: auto;
        overscroll-behavior: contain;
      }
      .failed {
        display: grid;
        place-items: center;
        margin: 0;
        height: 100%;
        background: var(--background-seethrough);
      }
    `,
  ];

  private readonly plugins = new ServiceConsumer(
    this,
    pluginContext,
    (plugins, signal) => {
      this.sync(plugins);
      plugins.on('change', () => this.sync(plugins), { signal });
    },
  );

  connectedCallback() {
    super.connectedCallback();
    this.listeners = new AbortController();
    window.addEventListener('keydown', this._onKeydown, {
      signal: this.listeners.signal,
    });
    if (this.plugins.value) this.sync(this.plugins.value);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.listeners?.abort();
    this.clear();
  }

  private clear() {
    this.shown?.controller.abort();
    this.shown = undefined;
    this.failed = false;
    this.toggleAttribute('open', false);
  }

  private sync(plugins: PluginService) {
    if (!this.isConnected) return;
    const item = plugins.openOverlay()?.item;
    // the same render function: still the same run of the same plugin
    if (item?.key === this.shown?.key && item?.render === this.shown?.render) {
      return;
    }
    this.clear();
    if (!item) return;
    const { key, title, render } = item;
    const container = document.createElement('div');
    container.className = 'plugin-overlay';
    const controller = new AbortController();
    const shown = { key, title, render, container, controller };
    this.shown = shown;
    this.toggleAttribute('open', true);
    void (async () => {
      try {
        await render(container, controller.signal);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error(`Overlay ${key} failed:`, error);
        this.failed = true;
      }
    })();
  }

  private readonly _onKeydown = (event: KeyboardEvent) => {
    const { shown } = this;
    if (!shown || event.key !== 'Escape' || event.defaultPrevented) return;
    const path = event.composedPath();
    const taken = path.some(
      target => target instanceof Element && target.matches(OWN_ESCAPE),
    );
    if (taken) return;
    event.preventDefault();
    // the focus goes with the overlay: back to the button it came from
    if (path.includes(this)) {
      const page = this.getRootNode() as ParentNode;
      const button = page.querySelector<HTMLElement>(
        `plugin-overlay-buttons [data-overlay="${shown.key}"]`,
      );
      // on a narrow screen it is in the menu instead
      if (button?.checkVisibility?.() === false) {
        page.querySelector<HTMLElement>('now-playing-menu')?.focus();
      } else button?.focus();
    }
    void this.plugins.value?.setOverlay(undefined);
  };

  render() {
    if (!this.shown) return nothing;
    if (this.failed) {
      return html`<p class="failed" role="status">
        ${this.shown.title} could not be shown.
      </p>`;
    }
    return this.shown.container;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'plugin-overlay': PluginOverlay;
  }
}
