import { css, html, LitElement, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { pluginContext } from '../../services/contexts';
import type { PluginService } from '../../services/plugin-service';
import { ServiceConsumer } from '../../services/service-consumer';
import boxedList from '../../styles/boxed-list';
import buttons from '../../styles/buttons';
import frostedGlass from '../../styles/frosted-glass';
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
const OWN_ESCAPE =
  'dialog[open], [popover], input:not([type=range]), textarea, select';

/**
 * The open overlay of the `nowPlayingOverlays` extension point, over the art
 * on Now playing. Its plugin renders into it once each time it opens; its
 * signal aborts when it closes, the page goes or the plugin stops. Escape
 * closes it. Swipes and clicks on it are its own: they neither change the
 * track nor open the large art. The app draws the panel around what the
 * plugin draws; with `data-message` on that, the panel is only as large as a
 * message, and the art stays in sight. While it loads something else, such as
 * the lyrics of the next track, the panel stays as it was.
 *
 * With `on-top` it shows the one that opens over another: always small, and
 * around it the overlay below can be used.
 */
@customElement('plugin-overlay')
export class PluginOverlay extends LitElement {
  @property({ type: Boolean, attribute: 'on-top' })
  onTop = false;
  @state()
  private shown: Shown | undefined;
  @state()
  private failed = false;
  private listeners: AbortController | undefined;
  /** What the plugin drew changed: its panel may need another shape. */
  private readonly drawn = new MutationObserver(() => this.shape());

  static styles = [
    buttons,
    boxedList,
    smallMuted,
    frostedGlass,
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
      :host([on-top]) {
        pointer-events: none;
      }
      .plugin-overlay,
      .failed {
        pointer-events: auto;
      }
      /* a panel of frosted glass (.frosted-glass), as the track's details */
      .plugin-overlay,
      .failed {
        box-sizing: border-box;
        border-radius: var(--radius-large);
      }
      .plugin-overlay {
        height: 100%;
        overflow-y: auto;
        scrollbar-width: var(--scrollbar-width);
        overscroll-behavior: contain;
        /* nothing drawn yet */
        &:empty {
          display: none;
        }
      }
      /* only a message: at the bottom, with the art in sight */
      .plugin-overlay.message,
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
      /* an answer is mostly there before this would show: the first time the
         whole panel waits, and later only the text in it */
      .plugin-overlay.first:has(> [data-message='loading']),
      .plugin-overlay:not(.first) > [data-message='loading'] {
        animation: appear var(--motion) 0.6s both;
      }
      .plugin-overlay:not(.message):has(> [data-message='loading']) {
        display: grid;
        place-content: center;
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
    this.drawn.disconnect();
    this.shown = undefined;
    this.failed = false;
    this.toggleAttribute('open', false);
  }

  /**
   * Makes the panel as small as a message, or as large as the art. Loading
   * says nothing about what comes, so then it keeps the shape it had: CSS
   * can't know that one.
   */
  private shape() {
    const container = this.shown?.container;
    if (this.onTop || !container?.hasChildNodes()) return;
    const message = container.querySelector<HTMLElement>(
      ':scope > [data-message]',
    );
    if (message?.dataset.message === 'loading') return;
    container.classList.remove('first');
    container.classList.toggle('message', !!message);
  }

  private sync(plugins: PluginService) {
    if (!this.isConnected) return;
    const item = plugins.openOverlay(this.onTop)?.item;
    // the same render function: still the same run of the same plugin
    if (item?.key === this.shown?.key && item?.render === this.shown?.render) {
      return;
    }
    this.clear();
    if (!item) return;
    const { key, title, render } = item;
    const container = document.createElement('div');
    // until something is there, as small as a message
    container.className = 'plugin-overlay frosted-glass first message';
    this.drawn.observe(container, {
      childList: true,
      subtree: true,
      attributeFilter: ['data-message'],
    });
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
    // the one on top closes first
    if (!this.onTop && this.plugins.value?.openOverlay(true)) return;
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
    void this.plugins.value?.setOverlay(undefined, this.onTop);
  };

  render() {
    if (!this.shown) return nothing;
    if (this.failed) {
      return html`<p class="failed frosted-glass" role="status">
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
