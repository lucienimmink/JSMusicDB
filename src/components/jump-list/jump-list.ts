import { LitElement, css, html } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import dialogBackdrop from '../../styles/dialog-backdrop';
import { showModalDialog } from '../../utils/open-layers';
import { focusRingInside } from '../../styles/focus-ring';

export class JumpEvent extends Event {
  static readonly eventName = 'jump';
  constructor(readonly label: string) {
    super(JumpEvent.eventName, { bubbles: true, composed: true });
  }
}

/* opens where it is, without the frosted glass over the page behind it */
const inPlace = css`
  dialog {
    max-width: none;
    transform: none;
    transition:
      opacity var(--popover-motion) var(--open-easing),
      overlay var(--popover-motion) allow-discrete,
      display var(--popover-motion) allow-discrete;
    @starting-style {
      &[open] {
        transform: none;
      }
    }
    &::backdrop {
      background: none;
      backdrop-filter: none;
    }
  }
`;

/* a popover below the heading it is opened from, within the window */
const popover = css`
  ${inPlace}
  dialog {
    --width: min(100vw - 1rem, 7 * var(--jump-size, var(--jump-cell)) + 3rem);
    width: var(--width);
    max-height: min(24rem, 100dvh - 1rem);
    margin: 0;
    inset: min(var(--from-y) + 4px, 100dvh - 24.5rem) auto auto
      clamp(0.5rem, var(--from-x), 100vw - var(--width) - 0.5rem);
    padding: 0.5rem;
    border-radius: var(--radius-popover);
    box-shadow: var(--popover-shadow);
  }
`;

/* the labels take the place of the list, over the whole window */
const full = css`
  ${inPlace}
  dialog {
    width: 100%;
    height: 100dvh;
    max-height: none;
    margin: 0;
    padding: max(2rem, env(safe-area-inset-top, 0px)) 1rem;
    border-radius: 0;
    background: color-mix(in srgb, var(--background) 94%, transparent);
    box-shadow: none;
  }
  ul {
    max-width: 24rem;
    min-height: 100%;
    margin-inline: auto;
    align-content: center;
  }
`;

/* small labels below each other, along the end of the window */
const strip = css`
  ${inPlace}
  dialog {
    width: max-content;
    max-height: calc(100dvh - 1rem);
    margin: auto 0.25rem auto auto;
    padding: 0.375rem 0.25rem;
    border-radius: 1.25rem;
    box-shadow: var(--popover-shadow);
    &:dir(rtl) {
      margin: auto auto auto 0.25rem;
    }
  }
  ul {
    grid-template-columns: auto;
    gap: 0;
  }
  button {
    min-width: 2.25rem;
    min-height: 1.5rem;
    padding: 0 0.375rem;
    border-radius: 0.75rem;
    color: var(--primary);
    font-size: 0.8125rem;
  }
`;

/**
 * A small dialog with the letters (or years) of a long list, to jump to one:
 * the libadwaita take on the old full-screen jump list. Open it with
 * `open()`, for instance from a list's headings; choosing a label fires a
 * `jump` event and closes it.
 *
 * It is a native modal dialog: the page behind it is inert, Escape or a
 * click outside closes it (closedby="any"), and focus goes back to whatever
 * opened it. Tab and Shift+Tab wrap around its labels, so focus stays in it
 * instead of moving on to the browser's toolbar.
 */
@customElement('jump-list')
export class JumpList extends LitElement {
  @property({ attribute: false })
  labels: (string | number)[] = [];
  /** The accessible name of the list of labels. */
  @property()
  label = 'Jump to';
  /** The label of the part of the list the user is in, highlighted. */
  @state()
  private current?: string;
  @query('dialog')
  private dialog?: HTMLDialogElement;

  static styles = css`
    ${dialogBackdrop}
    :host {
      display: contents;
    }
    dialog {
      box-sizing: border-box;
      /* as big as the window allows, up to a comfortable size */
      width: min(90vw, 48rem);
      max-height: 85dvh;
      margin: auto;
      padding: 0.75rem;
      overflow-y: auto;
      scrollbar-width: var(--scrollbar-width);
      border: none;
      border-radius: var(--radius-large);
      background: var(--background3);
      color: var(--text-color);
      box-shadow: var(--dialog-shadow);
      opacity: 0;
      transition: opacity var(--motion) var(--fade-easing);
      &[open] {
        opacity: 1;
      }
      @starting-style {
        &[open] {
          opacity: 0;
        }
      }
      /* On a phone it is a bottom sheet, like libadwaita's adaptive
         dialogs: full width and in reach of the thumb. */
      @media (width < 576px) {
        width: 100%;
        max-width: 100%;
        max-height: 75dvh;
        margin: auto 0 0;
        padding: 1rem 1rem calc(1rem + env(safe-area-inset-bottom));
        border-radius: var(--radius-large) var(--radius-large) 0 0;
        transform: translateY(100%);
        transition:
          opacity var(--motion) var(--fade-easing),
          transform var(--motion) var(--open-easing);
        &[open] {
          transform: none;
        }
        @starting-style {
          &[open] {
            transform: translateY(100%);
          }
        }
      }
      @media (prefers-reduced-motion: reduce) {
        transition: none;
      }
    }
    ul {
      display: grid;
      grid-template-columns: repeat(
        auto-fill,
        minmax(var(--jump-size, var(--jump-cell)), 1fr)
      );
      gap: 0.25rem;
      margin: 0;
      padding: 0;
      list-style: none;
      /* fingers need a little more room between the targets */
      @media (pointer: coarse) {
        gap: 0.5rem;
      }
    }
    button {
      box-sizing: border-box;
      width: 100%;
      min-height: var(--jump-cell);
      padding: 0 0.5rem;
      border: none;
      border-radius: var(--jump-radius);
      background: var(--jump-bg);
      color: inherit;
      font: inherit;
      font-size: var(--jump-text);
      font-weight: var(--strong-weight);
      font-variant-numeric: tabular-nums;
      cursor: pointer;
      /* no double-tap zoom delay or grey tap flash on touch screens */
      touch-action: manipulation;
      -webkit-tap-highlight-color: transparent;
      user-select: none;
      transition: var(--colour-transition);
      /* a hover state would stick after a tap */
      @media (hover: hover) {
        &:hover {
          background-color: var(--hover-bg);
        }
      }
      &:active {
        background-color: var(--active-bg);
      }
      &[aria-current='true'] {
        background-color: var(--jump-current-bg);
        color: var(--jump-current-color);
      }
      /* a band in the dialog colour keeps the ring visible on the
         highlighted label too */
      &:focus-visible {
        ${focusRingInside}
        box-shadow: inset 0 0 0 4px var(--background3);
      }
      @media (forced-colors: active) {
        &:hover {
          outline: 1px solid ButtonText;
        }
        &[aria-current='true'] {
          forced-color-adjust: none;
          background-color: SelectedItem;
          color: SelectedItemText;
        }
      }
    }
    @media (width >= 576px) {
      @container style(--jump: popover) {
        ${popover}
      }
      @container style(--jump: full) {
        ${full}
      }
    }
    @media (width < 576px) {
      @container style(--jump-narrow: popover) {
        ${popover}
      }
      @container style(--jump-narrow: full) {
        ${full}
      }
      @container style(--jump-narrow: strip) {
        ${strip}
      }
    }
  `;

  /** Opens it, with `current` highlighted and focused (by autofocus), if
   *  given; otherwise the dialog focuses its first label. `from` is the
   *  heading it is opened from, for a skin that has it as a popover there. */
  async open(current?: string | number, from?: Element) {
    const { left = 0, bottom = 0 } = from?.getBoundingClientRect() ?? {};
    this.style.setProperty('--from-x', `${left}px`);
    this.style.setProperty('--from-y', `${bottom}px`);
    this.current = current === undefined ? undefined : String(current);
    await this.updateComplete;
    if (this.dialog) showModalDialog(this.dialog);
  }

  close() {
    this.dialog?.close();
  }

  /** Keeps Tab focus in the dialog: past the last label is the first. */
  private _trapFocus(event: KeyboardEvent) {
    if (event.key !== 'Tab') return;
    const buttons = [
      ...this.renderRoot.querySelectorAll<HTMLButtonElement>('button'),
    ];
    const first = buttons.at(0);
    const last = buttons.at(-1);
    const current =
      this.renderRoot instanceof ShadowRoot
        ? this.renderRoot.activeElement
        : null;
    if (event.shiftKey && current === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && current === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  private _jump(label: string | number) {
    this.close();
    this.dispatchEvent(new JumpEvent(String(label)));
  }

  render() {
    return html`<dialog
      closedby="any"
      aria-label=${this.label}
      @keydown=${this._trapFocus}
    >
      <ul aria-label=${this.label}>
        ${this.labels.map(label => {
          const isCurrent = String(label) === this.current;
          return html`<li>
            <button
              type="button"
              aria-current=${isCurrent ? 'true' : 'false'}
              ?autofocus=${isCurrent}
              @click=${() => this._jump(label)}
            >
              ${label}
            </button>
          </li>`;
        })}
      </ul>
    </dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'jump-list': JumpList;
  }
  interface HTMLElementEventMap {
    [JumpEvent.eventName]: JumpEvent;
  }
}
