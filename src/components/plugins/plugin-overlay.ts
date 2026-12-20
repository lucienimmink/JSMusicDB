import { css, html, LitElement, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { pluginContext } from '../../services/contexts';
import type { PluginService } from '../../services/plugin-service';
import { ServiceConsumer } from '../../services/service-consumer';
import boxedList from '../../styles/boxed-list';
import buttons from '../../styles/buttons';
import smallMuted from '../../styles/small-muted';
import type { PanelRenderer } from '../../plugins/api.js';
import { telemetry } from '../../services/telemetry';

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
 * track nor open the large art. The app draws the panel around what the
 * plugin draws; with `data-message` on that, the panel is only as large as a
 * message, and the art stays in sight.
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
      /* the margin of the panel, as that of the controls below it */
      :host([open]) {
        display: block;
        box-sizing: border-box;
        padding: 0.5rem;
      }
      /* a panel of frosted glass, as the controls. The layer under the glass
         dims the art, so text reads on any cover */
      .plugin-overlay,
      .failed {
        box-sizing: border-box;
        border-radius: var(--radius-large);
        color: var(--text-color);
        background:
          var(--panel-info-background),
          color-mix(in srgb, var(--background) 60%, transparent);
        backdrop-filter: blur(24px) saturate(1.5);
        box-shadow: 0 2px 8px rgb(0 0 0 / 0.2);
      }
      .plugin-overlay {
        height: 100%;
        overflow-y: auto;
        overscroll-behavior: contain;
        /* nothing drawn yet */
        &:empty {
          display: none;
        }
      }
      /* only a message: at the bottom, with the art in sight */
      .plugin-overlay:has(> [data-message]),
      .failed {
        position: absolute;
        inset-inline: 1rem;
        bottom: 1rem;
        width: fit-content;
        height: auto;
        max-height: calc(100% - 2rem);
        margin: 0 auto;
        padding: 0.5rem 1rem;
        text-align: center;
      }
      /* an answer is mostly there before this would show */
      .plugin-overlay:has(> [data-message='loading']) {
        animation: appear 0.2s 0.6s both;
      }
      @keyframes appear {
        from {
          opacity: 0;
        }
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
        telemetry.plugin(`Overlay ${key} failed`, error);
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
