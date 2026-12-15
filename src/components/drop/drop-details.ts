import { css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import boxedList from '../../styles/boxed-list';
import dialog from '../../styles/dialog';
import { AppDialog, DIALOG_ID, dialogHeader } from '../dialog/app-dialog';

/**
 * A dialog with the details of a drop, such as the entries of a playlist
 * file that were not found. It adds itself to the page the first time.
 */
@customElement('drop-details')
export class DropDetails extends AppDialog {
  @state()
  private heading = '';
  @state()
  private description = '';
  @state()
  private items: string[] = [];

  static styles = [
    boxedList,
    dialog,
    css`
      :host {
        display: contents;
      }
      dialog {
        --dialog-width: 36rem;
      }
      .description {
        margin: 0 0 0.75rem;
        opacity: var(--dim-opacity);
      }
      .row {
        overflow-wrap: anywhere;
        font-family: var(--monospace-font, monospace);
        font-size: 0.875rem;
      }
    `,
  ];

  async show(heading: string, description: string, items: string[]) {
    this.heading = heading;
    this.description = description;
    this.items = items;
    await this.showModal();
  }

  render() {
    return html`<dialog
      id=${DIALOG_ID}
      aria-labelledby="drop-details-title"
      closedby="any"
    >
      ${dialogHeader(
        html`<h2 class="dialog-title" id="drop-details-title">
          ${this.heading}
        </h2>`,
      )}
      <div class="dialog-content">
        <p class="description">${this.description}</p>
        <ul class="boxed-list">
          ${this.items.map(item => html`<li class="row">${item}</li>`)}
        </ul>
      </div>
    </dialog>`;
  }
}

/** Shows details of a drop in a dialog. */
export const showDropDetails = (
  heading: string,
  description: string,
  items: string[],
) => {
  let element = document.querySelector('drop-details');
  if (!element) {
    element = document.createElement('drop-details');
    document.body.append(element);
  }
  return element.show(heading, description, items);
};

declare global {
  interface HTMLElementTagNameMap {
    'drop-details': DropDetails;
  }
}
