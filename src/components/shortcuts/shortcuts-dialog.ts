import { LitElement, css, html, nothing } from 'lit';
import { customElement, query } from 'lit/decorators.js';
import boxedList from '../../styles/boxed-list';
import dialog from '../../styles/dialog';
import { timesIcon } from '../icons/times';

type Shortcut = { title: string; subtitle?: string; keys: string[][] };

const MAC = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '');
const CTRL = MAC ? '⌘' : 'Ctrl';

/* Each shortcut is one or more key combinations, each a list of keys. */
const SECTIONS: { title: string; shortcuts: Shortcut[] }[] = [
  {
    title: 'General',
    shortcuts: [
      { title: 'Preferences', keys: [[CTRL, ',']] },
      { title: 'Keyboard shortcuts', keys: [[CTRL, '?']] },
      { title: 'Go back', keys: [['Alt', '←']] },
      { title: 'Close a dialog or the search bar', keys: [['Esc']] },
    ],
  },
  {
    title: 'Search',
    shortcuts: [
      { title: 'Search', keys: [[CTRL, 'F']] },
      {
        title: 'Search for what you type',
        subtitle: 'Not in Browse, which has filters',
        keys: [['A–Z'], ['0–9']],
      },
      { title: 'Go to the first result', keys: [['Enter']] },
    ],
  },
  {
    title: 'Playback',
    shortcuts: [
      { title: 'Play or pause', keys: [['Play/Pause']] },
      { title: 'Next track', keys: [['Next Track']] },
      { title: 'Previous track', keys: [['Previous Track']] },
      { title: 'Stop', keys: [['Stop']] },
    ],
  },
];

/**
 * AdwShortcutsDialog: the keyboard shortcuts, in sections, each a title and
 * its keys. The playback keys are the media keys of a keyboard or headset.
 */
@customElement('shortcuts-dialog')
export class ShortcutsDialog extends LitElement {
  @query('dialog')
  private dialog?: HTMLDialogElement;

  static get styles() {
    return [
      boxedList,
      dialog,
      css`
        :host {
          display: contents;
        }
        dialog {
          --dialog-width: 32rem;
        }
        .sections {
          display: grid;
          gap: 1.5rem;
          padding: 0 1rem 1.5rem;
        }
        section {
          display: grid;
          gap: 0.75rem;
        }
        h3 {
          margin: 0;
          padding-inline: 0.125rem;
          font-size: 0.9375rem;
          font-weight: 700;
        }
        .boxed-list {
          list-style: none;
        }
        .keys {
          display: flex;
          flex-wrap: wrap;
          justify-content: end;
          align-items: center;
          gap: 0.25rem;
          font-size: 0.875rem;
        }
        .combination {
          display: inline-flex;
          align-items: center;
          gap: 0.25rem;
        }
        .or {
          opacity: var(--dim-opacity);
        }
        kbd {
          min-width: 1.5em;
          padding: 0.125rem 0.5rem;
          border-radius: var(--radius-small);
          background: var(--button-bg);
          box-shadow: inset 0 -1px var(--border-colour);
          font: inherit;
          font-weight: 700;
          text-align: center;
        }
      `,
    ];
  }

  async show() {
    await this.updateComplete;
    if (!this.dialog?.open) this.dialog?.showModal();
  }
  close() {
    this.dialog?.close();
  }
  private _keys(keys: string[][]) {
    return html`<span class="keys">
      ${keys.map(
        (combination, index) =>
          html`${index ? html`<span class="or">or</span>` : ''}
            <span class="combination"
              >${combination.map(
                (key, i) => html`${i ? '+' : ''}<kbd>${key}</kbd>`,
              )}</span
            >`,
      )}
    </span>`;
  }
  render() {
    return html`<dialog aria-labelledby="shortcuts-title" closedby="any">
      <header class="dialog-header">
        <span class="start"></span>
        <h2 class="dialog-title" id="shortcuts-title">Keyboard Shortcuts</h2>
        <span class="end">
          <button
            type="button"
            class="header-button close-button"
            aria-label="Close"
            title="Close"
            @click=${this.close}
          >
            ${timesIcon}
          </button>
        </span>
      </header>
      <div class="dialog-content">
        <div class="sections">
          ${SECTIONS.map(
            ({ title, shortcuts }, index) =>
              html`<section aria-labelledby="section-${index}">
                <h3 id="section-${index}">${title}</h3>
                <ul class="boxed-list">
                  ${shortcuts.map(
                    shortcut =>
                      html`<li class="row">
                        <span class="row-text"
                          ><span class="row-title">${shortcut.title}</span>${
                            shortcut.subtitle
                              ? html`<span class="row-subtitle"
                                  >${shortcut.subtitle}</span
                                >`
                              : nothing
                          }</span
                        >
                        ${this._keys(shortcut.keys)}
                      </li>`,
                  )}
                </ul>
              </section>`,
          )}
        </div>
      </div>
    </dialog>`;
  }
}
