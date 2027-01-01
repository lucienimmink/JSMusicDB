import { css, html } from 'lit';
import { customElement, property, query } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import boxedList from '../../styles/boxed-list';
import buttons from '../../styles/buttons';
import dialog from '../../styles/dialog';
import smallMuted from '../../styles/small-muted';
import { copySheet } from '../../utils/window-styles';
import { AppDialog, DIALOG_ID, dialogHeader } from '../dialog/app-dialog';

/**
 * A plugin's dialog (host.dialog.open): the app's own AdwDialog, with the
 * plugin's title in the header bar and the plugin's content below it. The
 * host adds it to the page, renders into `content`, and takes it away again
 * once it closes.
 */
@customElement('plugin-dialog')
export class PluginDialog extends AppDialog {
  @property()
  heading = '';
  /** The language of the content, for screen readers. */
  @property()
  contentLang?: string;

  @query('.plugin-content')
  content!: HTMLElement;

  static styles = [
    buttons,
    boxedList,
    smallMuted,
    dialog,
    css`
      :host {
        display: contents;
      }
      dialog {
        --dialog-width: 44rem;
      }
      .plugin-content {
        padding: 0 1.5rem 1.5rem;
        line-height: 1.5;
        > * {
          max-inline-size: 70ch;
        }
      }
      a {
        color: var(--primary);
      }
    `,
  ];

  /** Adds stylesheets of the plugin, next to the dialog's own. */
  adoptStyles(sheets: CSSStyleSheet[]) {
    const root = this.shadowRoot;
    if (!root || !sheets.length) return;
    const view = this.ownerDocument.defaultView;
    const own =
      view && view !== window
        ? sheets.map(sheet => copySheet(sheet, view))
        : sheets;
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, ...own];
  }

  async show() {
    await this.showModal();
  }

  render() {
    return html`<dialog
      id=${DIALOG_ID}
      aria-labelledby="plugin-dialog-title"
      closedby="any"
      @close=${() => this.dispatchEvent(new Event('close'))}
    >
      ${dialogHeader(
        html`<h2 class="dialog-title" id="plugin-dialog-title">
          ${this.heading}
        </h2>`,
      )}
      <div class="dialog-content">
        <div class="plugin-content" lang=${ifDefined(this.contentLang)}></div>
      </div>
    </dialog>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'plugin-dialog': PluginDialog;
  }
}
