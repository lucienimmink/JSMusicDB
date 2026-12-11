import { LitElement, css, html } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';

export class JumpEvent extends Event {
  static readonly eventName = 'jump';
  constructor(readonly label: string) {
    super(JumpEvent.eventName, { bubbles: true, composed: true });
  }
}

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
      border: none;
      border-radius: var(--radius-large);
      background: var(--background3);
      color: var(--text-color);
      box-shadow: var(--dialog-shadow);
      /* fade in over a blurred, grey page, like the album art overlay */
      opacity: 0;
      transition: opacity 0.2s ease-in-out;
      &[open] {
        opacity: 1;
      }
      @starting-style {
        &[open] {
          opacity: 0;
        }
      }
      &::backdrop {
        background: transparent;
        backdrop-filter: blur(0px) grayscale(0);
        transition: backdrop-filter 0.2s ease-in-out;
      }
      &[open]::backdrop {
        backdrop-filter: blur(5px) grayscale(1);
      }
      @starting-style {
        &[open]::backdrop {
          backdrop-filter: blur(0px) grayscale(0);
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
          opacity 0.2s ease-in-out,
          transform 0.25s ease-out;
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
        &,
        &::backdrop {
          transition: none;
        }
      }
    }
    ul {
      display: grid;
      grid-template-columns: repeat(
        auto-fill,
        minmax(var(--jump-size, 3.5rem), 1fr)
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
      min-height: 3.5rem;
      padding: 0 0.5rem;
      border: none;
      border-radius: var(--radius-small);
      background: none;
      color: inherit;
      font: inherit;
      font-size: 1.25rem;
      font-weight: 700;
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
        background-color: var(--primary);
        color: var(--background3);
      }
      /* a band in the dialog colour keeps the ring visible on the
         highlighted label too */
      &:focus-visible {
        outline: 2px solid var(--focus-ring);
        outline-offset: -2px;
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
  `;

  /** Opens it, with `current` highlighted and focused, if given. */
  async open(current?: string | number) {
    this.current = current === undefined ? undefined : String(current);
    await this.updateComplete;
    this.dialog?.showModal();
    const button =
      this.renderRoot.querySelector<HTMLButtonElement>(
        'button[aria-current="true"]',
      ) ?? this.renderRoot.querySelector<HTMLButtonElement>('button');
    button?.focus();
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
        ${this.labels.map(
          label =>
            html`<li>
              <button
                type="button"
                aria-current=${String(label) === this.current ? 'true' : 'false'}
                @click=${() => this._jump(label)}
              >
                ${label}
              </button>
            </li>`,
        )}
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
