import { css, html } from 'lit';
import { customElement, query, state } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import { WindowElement } from '../../utils/window-element';

/** How long the pointer rests on something before its tooltip shows, in ms,
 *  unless a skin has another --tooltip-delay. */
export const TOOLTIP_DELAY = 500;
/** The same when a tooltip just showed: on to the next button in a bar. */
export const BROWSE_DELAY = 60;
/** Anything higher has its tooltip at the pointer, not below it, in px. */
const TALL = 96;

/** The keys that move the focus from one control to another. */
const FOCUS_KEYS = /^(Tab|Arrow\w+|Home|End)$/;

/** Another window has an HTMLElement of its own: no instanceof. */
const titleOf = (node: EventTarget | null) =>
  node && 'title' in node
    ? (node as HTMLElement).getAttribute?.('title')
    : null;

/** The element with the focus, inside whatever shadow roots it is in. */
const focused = (page: Document) => {
  let element = page.activeElement;
  while (element?.shadowRoot?.activeElement) {
    element = element.shadowRoot.activeElement;
  }
  return element;
};

/**
 * GtkTooltip for the whole app, plugins included: it shows the `title` of
 * what the pointer rests on, or what the keyboard moved the focus to, in
 * place of the browser's own tooltip. Markup needs no more than a `title`.
 *
 * The browser shows no tooltip for an empty title, so while the pointer is on
 * an element this one keeps its text, and gives it back afterwards. It is one
 * popover in the top layer, above dialogs and out of any clipped panel; where
 * it goes is up to the CSS. As a hint it leaves an open menu open, and goes
 * when a menu opens.
 * The browser hides a hint for a menu, a click or Escape, but not for the
 * wheel, typing or a pointer that moves away: those are up to this element.
 * A floating window has one of its own, for what is in that window.
 */
@customElement('app-tooltip')
export class AppTooltip extends WindowElement {
  @state()
  private text = '';
  /** Where the pointer is, and where it was as the tooltip showed. */
  private pointer = { x: 0, y: 0 };
  @state()
  private shownAt = this.pointer;
  @query('.tooltip')
  private tooltip?: HTMLElement;
  @query('.pointer')
  private pointerAnchor?: HTMLElement;
  private target: HTMLElement | undefined;
  /** Whether the target's title is empty for now, with its text kept here. */
  private taken = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private hiddenAt = -Infinity;
  private listeners: AbortController | undefined;
  /** A title that changes, as Play does to Pause, or that goes away. */
  private readonly titles = new MutationObserver(() => {
    const title = titleOf(this.target ?? null);
    if (title == null) this._leave();
    else if (title) {
      this.text = title;
      if (this.taken) this.target?.setAttribute('title', '');
    }
  });

  static styles = css`
    :host {
      display: contents;
    }
    .tooltip {
      position: fixed;
      inset: auto;
      /* below what it is about, in the middle; above it where that does not
         fit, and moved along to stay in the window */
      position-area: block-end;
      position-try-fallbacks: flip-block;
      margin: 6px;
      box-sizing: border-box;
      width: max-content;
      max-width: min(22rem, 100vw - 12px);
      padding: var(--tooltip-padding);
      border: 0;
      border-radius: var(--tooltip-radius);
      background: var(--tooltip-bg);
      color: var(--tooltip-color);
      box-shadow: var(--tooltip-shadow);
      font-size: var(--tooltip-size);
      font-weight: 400;
      line-height: 1.3;
      text-align: center;
      overflow-wrap: anywhere;
      pointer-events: none;
      opacity: 0;
      transition:
        opacity var(--motion-fast) var(--state-easing),
        overlay var(--motion-fast) allow-discrete,
        display var(--motion-fast) allow-discrete;
      &:popover-open {
        opacity: 1;
        @starting-style {
          opacity: 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        transition: none;
      }
      @media (forced-colors: active) {
        border: 1px solid CanvasText;
      }
    }
    .pointer {
      position: fixed;
      width: 1px;
      height: 24px;
      /* not hidden: the tooltip would be too */
      pointer-events: none;
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    this.listeners = new AbortController();
    const options = {
      signal: this.listeners.signal,
      capture: true,
      passive: true,
    };
    // pointermove rather than pointerover: that one stays inside a shadow
    // root when the pointer goes from one of its elements to another
    const page = this.ownerDocument;
    const view = page.defaultView ?? window;
    view.addEventListener('pointermove', this._onMove, options);
    view.addEventListener('pointerdown', this._hide, options);
    view.addEventListener('wheel', this._hide, options);
    view.addEventListener('keydown', this._hide, options);
    view.addEventListener('keyup', this._onKeyup, options);
    view.addEventListener('blur', this._leave, {
      signal: this.listeners.signal,
    });
    page.documentElement.addEventListener('pointerleave', this._leave, {
      signal: this.listeners.signal,
    });
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.listeners?.abort();
    this._leave();
  }

  private _onMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch') return;
    this.pointer = { x: event.clientX, y: event.clientY };
    const path = event.composedPath();
    const target = path.find(node => titleOf(node) != null) as
      HTMLElement | undefined;
    if (target && target === this.target && this.taken) return;
    // the keyboard's tooltip stays while the pointer moves over nothing
    if (!target && !this.taken) return;
    this._leave();
    if (target) this._enter(target, true);
  };
  private _onKeyup = (event: KeyboardEvent) => {
    if (!FOCUS_KEYS.test(event.key)) return;
    const target = focused(this.ownerDocument) as HTMLElement | null;
    if (!target || target === this.target) return;
    if (!target.matches(':focus-visible')) return;
    this._leave();
    this._enter(target, false);
  };

  /** The skin's delay, in ms: a time in CSS is in s or ms. */
  private get _delay() {
    const [, value, unit] =
      /^([\d.]+)(m?s)$/.exec(
        getComputedStyle(this).getPropertyValue('--tooltip-delay').trim(),
      ) ?? [];
    if (!unit) return TOOLTIP_DELAY;
    return Number(value) * (unit === 's' ? 1000 : 1);
  }
  private _enter(target: HTMLElement, byPointer: boolean) {
    const title = titleOf(target);
    if (!title) return;
    this.target = target;
    this.text = title;
    this.taken = byPointer;
    if (byPointer) target.setAttribute('title', '');
    this.titles.observe(target, { attributeFilter: ['title'] });
    const delay = this._delay;
    const browsing = Date.now() - this.hiddenAt < TOOLTIP_DELAY;
    this.timer = setTimeout(
      () => void this._show(),
      browsing ? Math.min(BROWSE_DELAY, delay) : delay,
    );
  }
  private async _show() {
    const target = this.target;
    this.shownAt = this.pointer;
    await this.updateComplete;
    if (!target?.isConnected || target !== this.target) return;
    const tall = this.taken && target.getBoundingClientRect().height > TALL;
    // what it is shown for is what the CSS places it by
    this.tooltip?.showPopover({
      source: tall ? this.pointerAnchor : target,
    });
  }
  /** Hides it until the pointer or the focus is on something else. */
  private _hide = () => {
    clearTimeout(this.timer);
    if (!this.tooltip?.matches(':popover-open')) return;
    this.tooltip.hidePopover();
    this.hiddenAt = Date.now();
  };
  private _leave = () => {
    this._hide();
    this.titles.disconnect();
    // unless it has a new title since
    if (this.taken && titleOf(this.target ?? null) === '') {
      this.target?.setAttribute('title', this.text);
    }
    this.target = undefined;
    this.taken = false;
  };

  /* hidden from screen readers: they read the title, or the label, itself */
  render() {
    const { x, y } = this.shownAt;
    return html`<div
        class="pointer"
        style=${styleMap({ left: `${x}px`, top: `${y}px` })}
      ></div>
      <div class="tooltip" popover="hint" aria-hidden="true">
        ${this.text}
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'app-tooltip': AppTooltip;
  }
}
