import { html, nothing } from 'lit';
import { customElement, query, state } from 'lit/decorators.js';
import {
  navigationContext,
  pluginContext,
  updateContext,
} from '../../services/contexts';
import type { DialogName } from '../../services/navigation-service';
import { ServiceConsumer } from '../../services/service-consumer';
import mainMenu from '../../styles/main-menu';
import updateBadge from '../../styles/update-badge';
import { barsIcon } from '../icons/bars';
import { readFileList } from '../../utils/drop/files';
import { PopoverMenu } from './popover-menu';

/** What Open files… offers: audio, playlist files, and covers to go with them. */
const OPEN_ACCEPT = [
  'audio/*',
  '.mp3',
  '.flac',
  '.m4a',
  '.mp4',
  '.aac',
  '.ogg',
  '.oga',
  '.opus',
  '.m3u',
  '.m3u8',
  '.cue',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
].join(',');

/** Each opens the preferences dialog at its page. */
const PREFERENCES = [
  { page: 'accounts', label: 'Accounts' },
  { page: 'playback', label: 'Playback' },
  { page: 'appearance', label: 'Appearance' },
  { page: 'library', label: 'Library' },
] as const;

const MAC = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '');

/**
 * The primary menu of the GNOME HIG: open-menu-symbolic at the end of a
 * header bar, with the app-wide items. It is not for moving between views;
 * the view switcher does that. Its sections: "Restart
 * to update" while an update waits, opening files and folders to play,
 * the preferences pages, then Keyboard Shortcuts and About. Plugin pages
 * have their own view.
 */
@customElement('main-menu')
export class MainMenu extends PopoverMenu {
  @state()
  private updateAvailable = false;

  private readonly navigation = new ServiceConsumer(this, navigationContext);
  private readonly plugins = new ServiceConsumer(
    this,
    pluginContext,
    (plugins, signal) => {
      plugins.on('change', () => this.requestUpdate(), { signal });
    },
  );
  protected readonly updates = new ServiceConsumer(
    this,
    updateContext,
    (updates, signal) => {
      this.updateAvailable = updates.available;
      updates.on(
        'available-change',
        ({ available }) => (this.updateAvailable = available),
        { signal },
      );
    },
  );

  @query('#open-files')
  private openFiles?: HTMLInputElement;
  @query('#open-folder')
  private openFolder?: HTMLInputElement;

  static styles = [mainMenu, updateBadge];

  /** Files or a folder to play, as a drop: for phones and the keyboard. */
  private _pick(input: HTMLInputElement | undefined) {
    this.menu?.hidePopover?.();
    input?.click();
  }
  private _opened(event: Event) {
    const input = event.target as HTMLInputElement;
    const files = [...(input.files ?? [])];
    input.value = '';
    if (!files.length) return;
    const source = readFileList(files);
    void import('../../utils/drop/drop').then(drop => drop.playDrop(source));
    this.button?.focus();
  }

  private get _label() {
    return this.updateAvailable ? 'Main menu (update available)' : 'Main menu';
  }

  private _open(dialog: DialogName, page?: string) {
    // the dialog gives the focus back to what had it: the menu button
    this._close();
    this.navigation.value?.openDialog(dialog, page);
  }

  /** Whether the server has plugins is asked again, until it is known, so
   *  Plugins shows even when the app could not ask at startup. */
  private _onMenuToggle = (e: ToggleEvent) => {
    this._onToggle(e);
    const plugins = this.plugins.value;
    if (e.newState === 'open' && plugins?.supported === undefined) {
      void plugins?.refresh();
    }
  };

  private _restart() {
    this._close();
    this.updates.value?.applyUpdate();
  }

  private _item(
    label: string,
    activate: () => void,
    accel?: string,
    badge = false,
  ) {
    return html`<button
      role="menuitem"
      tabindex="-1"
      aria-keyshortcuts=${accel ? accel.replace(MAC ? '⌘' : 'Ctrl', MAC ? 'Meta' : 'Control') : nothing}
      @click=${activate}
    >
      <span>${label}</span>
      ${accel ? html`<span class="accel" aria-hidden="true">${accel}</span>` : nothing}
      ${badge ? html`<i class="update-badge" aria-hidden="true"></i>` : nothing}
    </button>`;
  }

  render() {
    const ctrl = MAC ? '⌘' : 'Ctrl';
    return html`
      <button
        class="menu-button"
        popovertarget="main-menu"
        aria-haspopup="menu"
        @pointerdown=${() => (this.byPointer = true)}
        @keydown=${() => (this.byPointer = false)}
        aria-label=${this._label}
        title=${this._label}
      >
        ${barsIcon}${
          this.updateAvailable
            ? html`<i class="update-badge" aria-hidden="true"></i>`
            : nothing
        }
      </button>
      <div
        id="main-menu"
        popover
        role="menu"
        tabindex="-1"
        aria-label="Main menu"
        @toggle=${this._onMenuToggle}
        @keydown=${this._onKeydown}
      >
        ${
          this.updateAvailable
            ? html`${this._item(
                  'Restart to update',
                  () => this._restart(),
                  undefined,
                  true,
                )}
                <div role="separator"></div>`
            : nothing
        }
        ${this._item('Open Files…', () => this._pick(this.openFiles))}
        ${this._item('Open Folder…', () => this._pick(this.openFolder))}
        <div role="separator"></div>
        <div role="group" aria-labelledby="preferences-label">
          <div class="section-label" id="preferences-label" aria-hidden="true">
            Preferences
          </div>
          ${PREFERENCES.map(({ page, label }) =>
            this._item(label, () => this._open('preferences', page)),
          )}
          ${
            this.plugins.value?.supported
              ? this._item('Plugins', () =>
                  this._open('preferences', 'plugins'),
                )
              : nothing
          }
        </div>
        <div role="separator"></div>
        ${this._item(
          'Keyboard Shortcuts',
          () => this._open('shortcuts'),
          `${ctrl}+?`,
        )}
        ${this._item('About JSMusicDB', () => this._open('about'))}
      </div>
      <input
        id="open-files"
        type="file"
        multiple
        accept=${OPEN_ACCEPT}
        hidden
        @change=${this._opened}
      />
      <input
        id="open-folder"
        type="file"
        webkitdirectory
        hidden
        @change=${this._opened}
      />
    `;
  }
}
