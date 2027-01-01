import { css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { timesIcon } from '../icons/times';
import '../loading-indicator/loading-indicator';
import { ToastEvent, type ToastAction } from './toast-event';
import { focusRing } from '../../styles/focus-ring';
import { dialogChanges, topDialog } from '../../utils/open-layers';
import { WindowElement } from '../../utils/window-element';

/** How long a toast stays, as an AdwToast's default timeout. */
export const TOAST_TIMEOUT = 5000;

/**
 * An AdwToastOverlay: shows the toast a ToastEvent asks for, one at a time,
 * at the bottom of the window above the player. A newer toast replaces the
 * one before it. A toast that waits for something shows a spinner and stays
 * until it is done; then, as any other, it goes after a few seconds or with
 * its close button. Its region is a live status, so screen readers read it.
 * While a modal dialog is open it is in there: outside it no button works, and
 * screen readers hear nothing. A floating window has one of its own, for the
 * events of that window.
 */
@customElement('app-toast')
export class AppToast extends WindowElement {
  @state()
  private toast:
    { title: string; busy: boolean; actions: ToastAction[] } | undefined;
  private shown = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners: AbortController | undefined;
  /** Keeps its place in the page while it is in a dialog. */
  private readonly place = document.createComment('app-toast');

  static styles = css`
    :host {
      position: fixed;
      z-index: 10;
      inset: auto 0
        calc(
          var(--app-bottom, 0px) + var(--toast-lift, 0px) + var(--toast-margin)
        );
      display: flex;
      /* not a popover's box: it is one only to be above an open dialog */
      width: auto;
      height: auto;
      margin: 0;
      padding: 0;
      border: 0;
      overflow: visible;
      background: none;
      color: inherit;
      justify-content: var(--toast-align);
      pointer-events: none;
      --from: 0.75rem;
    }
    /* a skin can have it at the top, below the header bar */
    @container style(--toast-side: top) {
      :host {
        inset: calc(var(--app-top, 0px) + var(--toast-margin)) 0 auto;
        --from: -0.75rem;
      }
    }
    .toast {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      box-sizing: border-box;
      min-width: min(var(--toast-min-width), 100vw - 1.5rem);
      min-height: 2.75rem;
      max-width: calc(100vw - 1.5rem);
      margin-inline: 0.75rem;
      padding-block: 0.375rem;
      padding-inline: 1.25rem 0.375rem;
      border-radius: var(--toast-corners);
      background: var(--toast-bg);
      color: var(--toast-color);
      box-shadow:
        0 0 0 1px rgb(0 0 6 / 3%),
        0 2px 8px 2px rgb(0 0 6 / 20%);
      pointer-events: auto;
      transition:
        opacity var(--motion) var(--open-easing),
        translate var(--motion) var(--open-easing);
      @starting-style {
        opacity: 0;
        translate: 0 var(--from);
      }
      @media (prefers-reduced-motion: reduce) {
        transition: none;
      }
    }
    loading-indicator {
      flex: 0 0 auto;
      width: 1.125rem;
    }
    /* a flat button on the toast, as AdwToast's button */
    .action {
      flex: 0 0 auto;
      min-height: 2rem;
      padding: 0 0.75rem;
      border: 0;
      border-radius: var(--radius-toast);
      background: color-mix(in srgb, currentColor 10%, transparent);
      color: inherit;
      font: inherit;
      font-weight: var(--strong-weight);
      cursor: pointer;
      &:hover {
        background: color-mix(in srgb, currentColor 15%, transparent);
      }
      &:active {
        background: color-mix(in srgb, currentColor 25%, transparent);
      }
      &:focus-visible {
        ${focusRing}
      }
    }
    .title {
      flex: 1 1 auto;
      overflow-wrap: anywhere;
    }
    .close {
      flex: 0 0 auto;
      display: grid;
      place-items: center;
      width: 2rem;
      height: 2rem;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      color: inherit;
      cursor: pointer;
      &:hover {
        background: color-mix(in srgb, currentColor 10%, transparent);
      }
      &:active {
        background: color-mix(in srgb, currentColor 20%, transparent);
      }
      &:focus-visible {
        ${focusRing}
      }
      svg {
        width: 1rem;
        height: 1rem;
      }
    }
  `;

  connectedCallback() {
    super.connectedCallback();
    // in the top layer when it shows a toast: above a dialog that is open
    this.popover = 'manual';
    this.listeners = new AbortController();
    const view = this.ownerDocument.defaultView ?? window;
    view.addEventListener(ToastEvent.eventName, this._show, {
      signal: this.listeners.signal,
    });
    // those are dialogs of the app's own window
    if (view !== window) return;
    dialogChanges.addEventListener('change', this._follow, {
      signal: this.listeners.signal,
    });
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.listeners?.abort();
    // gone with the dialog it was in
    queueMicrotask(() => {
      if (!this.isConnected && this.place.isConnected) this._follow();
    });
  }

  /** Goes into the dialog on top, or back to its place without one. */
  private _follow = () => {
    // without a toast there is no need to go into a dialog
    const dialog = this.toast && this.ownerDocument === document && topDialog();
    if (dialog) {
      if (this.parentNode === dialog) return;
      if (!this.place.isConnected) this.before(this.place);
      dialog.append(this);
    } else if (this.place.isConnected) {
      this.place.replaceWith(this);
    } else {
      return;
    }
    if (this.toast) this._toTop();
  };

  private _show = (event: ToastEvent) => {
    const shown = ++this.shown;
    clearTimeout(this.timer);
    const { title, pending, failure, actions } = event;
    this.toast = { title, busy: !!pending, actions };
    this._follow();
    this._toTop();
    // a toast with a button waits for the user
    if (actions.length) return;
    if (!pending) {
      this._dismissLater(shown);
      return;
    }
    void pending
      .catch(error => {
        console.error(error);
        return failure;
      })
      .then(result => {
        if (shown !== this.shown) return;
        this.toast = result
          ? { title: result, busy: false, actions: [] }
          : undefined;
        this._dismissLater(shown);
      });
  };
  /** Above everything, also a dialog opened after it last showed. */
  private _toTop() {
    if (!this.isConnected || typeof this.showPopover !== 'function') return;
    try {
      if (this.matches(':popover-open')) this.hidePopover();
      this.showPopover();
    } catch {
      // a browser without popovers: it stays where it is
    }
  }
  private _dismissLater(shown: number) {
    this.timer = setTimeout(() => {
      if (shown === this.shown) this.toast = undefined;
    }, TOAST_TIMEOUT);
  }
  private _run(action: ToastAction) {
    this._dismiss();
    void action.run();
  }
  /** Closed, it stays closed: what it waited for does not bring it back. */
  private _dismiss() {
    this.shown++;
    clearTimeout(this.timer);
    this.toast = undefined;
  }

  render() {
    const toast = this.toast;
    return html`<div role="status">
      ${
        toast
          ? html`<div class="toast">
              ${
                toast.busy
                  ? html`<loading-indicator
                      aria-hidden="true"
                    ></loading-indicator>`
                  : nothing
              }
              <span class="title">${toast.title}</span>
              ${toast.actions.map(
                action =>
                  html`<button
                    type="button"
                    class="action"
                    @click=${() => this._run(action)}
                  >
                    ${action.label}
                  </button>`,
              )}
              <button
                type="button"
                class="close"
                aria-label="Close"
                title="Close"
                @click=${this._dismiss}
              >
                ${timesIcon}
              </button>
            </div>`
          : nothing
      }
    </div>`;
  }
}
