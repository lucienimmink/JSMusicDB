import { css, html, nothing } from 'lit';
import { customElement } from 'lit/decorators.js';
import boxedList from '../../styles/boxed-list';
import dialog from '../../styles/dialog';
import { AppDialog, DIALOG_ID, dialogHeader } from '../dialog/app-dialog';

type Shortcut = { title: string; subtitle?: string; keys: string[][] };

const MAC = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '');
const CTRL = MAC ? '⌘' : 'Ctrl';
const ALT = MAC ? '⌥' : 'Alt';

/* Each shortcut is one or more key combinations, each a list of keys. */
const SECTIONS: { title: string; shortcuts: Shortcut[] }[] = [
  {
    title: 'General',
    shortcuts: [
      { title: 'Open files', keys: [[CTRL, 'O']] },
      { title: 'Open a folder', keys: [['Shift', CTRL, 'O']] },
      { title: 'Preferences', keys: [[CTRL, ',']] },
      { title: 'Keyboard shortcuts', keys: [[CTRL, '?']] },
      { title: 'Go back', keys: [[ALT, '←']] },
      { title: 'Close a dialog or the search bar', keys: [['Esc']] },
    ],
  },
  {
    title: 'Search',
    shortcuts: [
      { title: 'Search', keys: [[CTRL, 'F']] },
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
  {
    title: 'Seek bar',
    shortcuts: [
      { title: 'Back or forward 5 seconds', keys: [['←'], ['→']] },
      {
        title: 'Back or forward 30 seconds',
        keys: [['Page Down'], ['Page Up']],
      },
      { title: 'Start or end of the track', keys: [['Home'], ['End']] },
    ],
  },
  {
    title: 'Column browser',
    shortcuts: [
      { title: 'Previous or next item', keys: [['↑'], ['↓']] },
      { title: 'A page up or down', keys: [['Page Up'], ['Page Down']] },
      { title: 'First or last item', keys: [['Home'], ['End']] },
      {
        title: 'Find an item',
        subtitle: 'Type the start of its name',
        keys: [['A–Z'], ['0–9']],
      },
      {
        title: 'Open and go to the next column',
        keys: [['Enter'], ['→']],
      },
      { title: 'Previous column', keys: [['←']] },
      {
        title: 'Filter the artists or albums',
        subtitle: 'From the first item of the column',
        keys: [['↑']],
      },
      {
        title: 'Open the first match',
        subtitle: 'In a filter',
        keys: [['Enter']],
      },
      {
        title: 'Clear the filter',
        subtitle: 'In a filter; when it is empty, back to the column',
        keys: [['Esc']],
      },
      {
        title: 'Resize the columns and the playlist',
        subtitle: 'On the divider',
        keys: [['↑'], ['↓']],
      },
    ],
  },
];

/**
 * AdwShortcutsDialog: the keyboard shortcuts, in sections, each a title and
 * its keys. The playback keys are the media keys of a keyboard or headset;
 * the seek bar and column browser keys work where they have the focus.
 */
@customElement('shortcuts-dialog')
export class ShortcutsDialog extends AppDialog {
  static styles = [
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
      /* wide screens: the sections in columns, a section never split, and
         rows a bit tighter, so every shortcut fits without scrolling */
      @media (min-width: 1024px) {
        dialog {
          --dialog-width: 60rem;
        }
        .sections {
          display: block;
          columns: 2;
          column-gap: 1.5rem;
        }
        section {
          break-inside: avoid;
          margin-block-end: 1.25rem;
        }
        .row {
          min-height: 2.75rem;
          padding-block: 0.25rem;
        }
        .keys {
          flex-wrap: nowrap;
        }
      }
      @media (min-width: 1280px) {
        dialog {
          --dialog-width: 76rem;
        }
        .sections {
          columns: 3;
        }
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

  show() {
    return this.showModal();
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
    return html`<dialog
      id=${DIALOG_ID}
      aria-labelledby="shortcuts-title"
      closedby="any"
    >
      ${dialogHeader(
        html`<h2 class="dialog-title" id="shortcuts-title">
          Keyboard Shortcuts
        </h2>`,
      )}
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
