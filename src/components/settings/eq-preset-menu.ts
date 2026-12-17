import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import mainMenu from '../../styles/main-menu';
import { viewMoreIcon } from '../icons/view-more';
import { PopoverMenu } from '../main-menu/popover-menu';

export type PresetAction =
  'duplicate' | 'import' | 'paste' | 'export' | 'delete';

/** What the preset menu sends: an item was chosen. */
export class PresetActionEvent extends Event {
  static readonly eventName = 'preset-action';
  constructor(readonly action: PresetAction) {
    super(PresetActionEvent.eventName, { bubbles: true, composed: true });
  }
}

/**
 * The Equalizer page's preset menu (view-more-symbolic): Duplicate; Import
 * from a file or the clipboard, Export; Delete, except for Flat.
 */
@customElement('eq-preset-menu')
export class EqPresetMenu extends PopoverMenu {
  /** The active preset can be deleted: it is not Flat. */
  @property({ type: Boolean })
  deletable = false;

  static styles = [mainMenu];

  private _choose(action: PresetAction) {
    this._close();
    this.dispatchEvent(new PresetActionEvent(action));
  }

  render() {
    const item = (label: string, action: PresetAction) =>
      html`<button
        role="menuitem"
        tabindex="-1"
        @click=${() => this._choose(action)}
      >
        ${label}
      </button>`;
    return html`
      <button
        class="menu-button"
        popovertarget="preset-menu"
        aria-haspopup="menu"
        aria-label="Preset menu"
        title="Preset menu"
        @pointerdown=${() => (this.byPointer = true)}
        @keydown=${() => (this.byPointer = false)}
      >
        ${viewMoreIcon}
      </button>
      <div
        id="preset-menu"
        popover
        role="menu"
        tabindex="-1"
        aria-label="Preset menu"
        @toggle=${this._onToggle}
        @keydown=${this._onKeydown}
      >
        ${item('Duplicate', 'duplicate')}
        <div role="separator"></div>
        ${item('Import from file…', 'import')}
        ${item('Paste from clipboard', 'paste')} ${item('Export…', 'export')}
        ${
          this.deletable
            ? html`<div role="separator"></div>
                ${item('Delete', 'delete')}`
            : nothing
        }
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'eq-preset-menu': EqPresetMenu;
  }
  interface HTMLElementEventMap {
    [PresetActionEvent.eventName]: PresetActionEvent;
  }
}
