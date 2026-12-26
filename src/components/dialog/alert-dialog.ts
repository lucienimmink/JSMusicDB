import { css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import buttons from '../../styles/buttons';
import dialog from '../../styles/dialog';
import { AppDialog, DIALOG_ID } from './app-dialog';

/** What an alert asks: a question, what follows, and the button that does it. */
export interface Alert {
  heading: string;
  body: string;
  /** The label of the button that does it, as "Clear" or "Log Out". */
  action: string;
  /** A suggested action, in the accent colour, for one that is not destructive. */
  suggested?: boolean;
}

/* as wide as its text, between the least and the most of the skin */
const alertWidth = css`
  --room: calc(100% - 2 * var(--dialog-margin));
  width: fit-content;
  min-width: min(var(--room), var(--alert-min-width));
  max-width: min(var(--room), var(--alert-max-width));
`;

/**
 * AdwAlertDialog: a small dialog that asks before something that cannot be
 * undone, with Cancel and a destructive button that says what it does, or
 * a suggested one when it is not destructive. On
 * phones it is a sheet at the bottom, or stays a small dialog, as the skin
 * has it. Escape or a click outside cancels.
 */
@customElement('alert-dialog')
export class AlertDialog extends AppDialog {
  @state()
  private alert: Alert = { heading: '', body: '', action: '' };
  private answer?: (confirmed: boolean) => void;

  static styles = [
    buttons,
    dialog,
    css`
      :host {
        display: contents;
        --dialog-narrow: var(--alert-narrow);
      }
      @media (min-width: 576px) {
        dialog {
          ${alertWidth}
        }
      }
      @container style(--dialog-narrow: window) {
        dialog {
          ${alertWidth}
        }
      }
      .body {
        display: grid;
        gap: 0.5rem;
        padding: 1.5rem 1.5rem 1rem;
        text-align: var(--alert-align);
      }
      h2 {
        margin: 0;
        font-size: 1.25rem;
        font-weight: var(--title-weight);
      }
      p {
        margin: 0;
      }
      .responses {
        /* beside each other, or the action above Cancel when their labels
           do not fit */
        display: flex;
        flex-wrap: wrap-reverse;
        justify-content: flex-end;
        gap: 0.75rem;
        padding: 0.5rem 1.5rem 1.5rem;
        .btn {
          flex: var(--alert-button);
          min-width: max-content;
          margin: 0;
        }
      }
      /* or the action first, and above Cancel; the Tab key follows */
      @container style(--alert-action: first) {
        .responses {
          flex-wrap: wrap;
          reading-flow: flex-visual;
        }
        .action {
          order: -1;
        }
      }
    `,
  ];

  /** Asks; true once the action is chosen, false when cancelled. */
  async ask(alert: Alert) {
    this.answer?.(false);
    this.alert = alert;
    await this.showModal();
    return new Promise<boolean>(resolve => (this.answer = resolve));
  }

  private _respond(confirmed: boolean) {
    const answer = this.answer;
    this.answer = undefined;
    this.close();
    answer?.(confirmed);
  }

  render() {
    const { heading, body, action, suggested } = this.alert;
    return html`<dialog
      id=${DIALOG_ID}
      role="alertdialog"
      aria-labelledby="alert-heading"
      aria-describedby="alert-body"
      closedby="any"
      @close=${() => this._respond(false)}
    >
      <div class="body">
        <h2 id="alert-heading">${heading}</h2>
        <p id="alert-body">${body}</p>
      </div>
      <div class="responses">
        <button
          type="button"
          class="btn btn-secondary"
          autofocus
          @click=${() => this._respond(false)}
        >
          Cancel
        </button>
        <button
          type="button"
          class="btn action ${suggested ? 'btn-primary' : 'btn-destructive'}"
          @click=${() => this._respond(true)}
        >
          ${action}
        </button>
      </div>
    </dialog>`;
  }
}

/**
 * Asks before something that cannot be undone. The dialog goes in the
 * document's body, so it opens over any other dialog.
 */
export const confirmAction = (alert: Alert) => {
  let element = document.querySelector('alert-dialog');
  if (!element) {
    element = document.createElement('alert-dialog');
    document.body.append(element);
  }
  return element.ask(alert);
};

declare global {
  interface HTMLElementTagNameMap {
    'alert-dialog': AlertDialog;
  }
}
