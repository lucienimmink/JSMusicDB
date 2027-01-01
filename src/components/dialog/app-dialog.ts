import { html } from 'lit';
import { query } from 'lit/decorators.js';
import { showModalDialog } from '../../utils/open-layers';
import { WindowElement } from '../../utils/window-element';
import { timesIcon } from '../icons/times';

/** The id of the `<dialog>` an AppDialog renders, for its close button. */
export const DIALOG_ID = 'dialog';

/**
 * An AdwDialog: a modal `<dialog id=${DIALOG_ID} closedby="any">` in the
 * shadow root, with dialogHeader() at the top. Escape, a click outside and
 * the close button close it without a script of their own; Back closes it too
 * (utils/open-layers), after going back inside it (goBack).
 */
export abstract class AppDialog extends WindowElement {
  @query('dialog')
  protected dialog?: HTMLDialogElement;

  /** Opens the dialog, once it is rendered; does nothing while it is open. */
  protected async showModal() {
    await this.updateComplete;
    if (!this.dialog || this.dialog.open) return;
    // Back is for the app's own window
    if (this.ownerDocument !== document) {
      this.dialog.showModal();
      return;
    }
    showModalDialog(this.dialog, () => this.goBack());
  }

  /** Back, from a page inside the dialog; false when none is open. */
  protected goBack() {
    return false;
  }

  close() {
    this.dialog?.close();
  }
}

/**
 * The header bar of a dialog: what goes at its start (a back button), its
 * title, and the close button, which closes the dialog by itself (an invoker
 * command).
 */
export const dialogHeader = (title: unknown, start: unknown = '') =>
  html`<header class="dialog-header">
    <span class="start">${start}</span>
    ${title}
    <span class="end">
      <button
        type="button"
        class="header-button close-button"
        aria-label="Close"
        title="Close"
        commandfor=${DIALOG_ID}
        command="close"
      >
        ${timesIcon}
      </button>
    </span>
  </header>`;
