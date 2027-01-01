import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { PluginService } from '../../services/plugin-service';
import { telemetry } from '../../services/telemetry';
import boxedList from '../../styles/boxed-list';
import buttons from '../../styles/buttons';
import smallMuted from '../../styles/small-muted';
import { WindowElement } from '../../utils/window-element';

type Overlay = ReturnType<PluginService['nowPlayingOverlays']>[number]['item'];

/**
 * A small overlay of a plugin (`onTop`), such as a volume slider, away from
 * Now playing: in a popover at the button that opens it. It is a popover
 * itself: whoever draws it gives it the `popover` attribute and its place,
 * with `position-anchor`. As on Now playing, the plugin draws into it each
 * time it opens, and its signal aborts when it closes or the plugin stops.
 */
@customElement('plugin-popover')
export class PluginPopover extends WindowElement {
  @property({ attribute: false })
  item?: Overlay;
  @state()
  private container?: HTMLElement;
  @state()
  private failed = false;
  private controller?: AbortController;

  static styles = [
    buttons,
    boxedList,
    smallMuted,
    css`
      :host {
        position: fixed;
        inset: auto;
        margin: 6px 0;
        box-sizing: border-box;
        max-width: calc(100vw - 1rem);
        padding: var(--popover-padding);
        border: 0;
        border-radius: var(--radius-popover);
        background: var(--background3);
        color: var(--text-color);
        box-shadow: var(--popover-shadow);
        text-shadow: none;
        transition:
          var(--colour-transition),
          opacity var(--popover-motion) var(--fade-easing),
          translate var(--popover-motion) var(--open-easing),
          scale var(--popover-motion) var(--open-easing);
      }
      :host(:focus) {
        outline: none;
      }
      @starting-style {
        :host(:popover-open) {
          opacity: 0;
          translate: 0 var(--popover-shift);
          scale: var(--popover-scale);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        :host {
          transition: var(--colour-transition);
        }
      }
      p {
        margin: 0;
      }
    `,
  ];

  constructor() {
    super();
    // before it shows, so that its place is right for what is in it
    this.addEventListener('beforetoggle', event => {
      if ((event as ToggleEvent).newState === 'open') this.start();
      else this.stop();
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.stop();
  }

  protected willUpdate() {
    // the plugin was replaced while it is open
    if (this.controller && this.item?.render !== this.running) this.start();
  }

  private running?: Overlay['render'];

  private stop() {
    this.controller?.abort();
    this.controller = undefined;
    this.running = undefined;
    this.container = undefined;
    this.failed = false;
  }

  private start() {
    this.stop();
    const { item } = this;
    if (!item) return;
    const controller = new AbortController();
    const container = document.createElement('div');
    this.controller = controller;
    this.container = container;
    this.running = item.render;
    void (async () => {
      try {
        await item.render(container, controller.signal);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error(`Overlay ${item.key} failed:`, error);
        telemetry.plugin(`Overlay ${item.key} failed`, error);
        this.failed = true;
      }
    })();
  }

  render() {
    if (this.failed) {
      return html`<p role="status">${this.item?.title} could not be shown.</p>`;
    }
    return this.container ?? nothing;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'plugin-popover': PluginPopover;
  }
}
