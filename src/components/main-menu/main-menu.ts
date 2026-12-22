import { html, nothing } from 'lit';
import { customElement, query, state } from 'lit/decorators.js';
import {
  libraryContext,
  navigationContext,
  pluginContext,
  settingsContext,
  updateContext,
} from '../../services/contexts';
import type { DialogName } from '../../services/navigation-service';
import { ServiceConsumer } from '../../services/service-consumer';
import mainMenu from '../../styles/main-menu';
import updateBadge from '../../styles/update-badge';
import { barsIcon } from '../icons/bars';
import { computerIcon } from '../icons/computer';
import { moonIcon } from '../icons/moon';
import { sunIcon } from '../icons/sun';
import { getSettingByName, type Theme } from '../../utils/settings';
import { ToastEvent } from '../toast/toast-event';
import { PopoverMenu } from './popover-menu';
import { getJwt, getRescan, getServer } from '../../utils/node-mp3stream';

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

/** Rescan says what it does: the server scans, not this app. */
const RESCAN_HINT =
  'Let the server scan all music files again. The collection updates ' +
  'once the scan is done.';

/** The style switcher's choices. */
const STYLES: { theme: Theme; label: string; icon: unknown }[] = [
  { theme: 'system', label: 'Follow system style', icon: computerIcon },
  { theme: 'light', label: 'Light style', icon: sunIcon },
  { theme: 'dark', label: 'Dark style', icon: moonIcon },
];

/**
 * The primary menu of the GNOME HIG: open-menu-symbolic at the end of a
 * header bar, with the app-wide items. It is not for moving between views;
 * the view switcher does that. Its sections: the style switcher, "Restart
 * to update" while an update waits, opening files and folders to play and
 * refreshing the collection, the preferences pages, then Keyboard Shortcuts
 * and About. Plugin pages have their own view.
 */
@customElement('main-menu')
export class MainMenu extends PopoverMenu {
  @state()
  private updateAvailable = false;
  @state()
  private theme: Theme = 'system';

  private readonly navigation = new ServiceConsumer(this, navigationContext);
  private readonly library = new ServiceConsumer(this, libraryContext);
  private readonly settings = new ServiceConsumer(
    this,
    settingsContext,
    (settings, signal) => {
      void getSettingByName('theme').then(theme => (this.theme = theme));
      settings.on(
        'change',
        ({ setting, value }) => {
          if (setting === 'theme') this.theme = value as Theme;
        },
        { signal },
      );
    },
  );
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

  private shortcuts?: AbortController;
  connectedCallback() {
    super.connectedCallback();
    this.shortcuts = new AbortController();
    window.addEventListener('keydown', this._onShortcut, {
      signal: this.shortcuts.signal,
    });
  }
  disconnectedCallback() {
    this.shortcuts?.abort();
    super.disconnectedCallback();
  }
  /** Ctrl+O opens files, Shift+Ctrl+O a folder, as in the menu. */
  private _onShortcut = (event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    if (event.defaultPrevented || event.key.toLowerCase() !== 'o') return;
    event.preventDefault();
    this._pick(event.shiftKey ? this.openFolder : this.openFiles);
  };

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
    void Promise.all([
      import('../../utils/drop/files'),
      import('../../utils/drop/drop'),
    ]).then(([read, drop]) => drop.playDrop(read.readFileList(files)));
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

  private _setTheme(theme: Theme) {
    this.theme = theme;
    void this.settings.value?.set('theme', theme, this);
  }

  /**
   * Lets the server scan the collection again, with a toast that says so;
   * the header bar shows the scan, and the collection loads when it is done.
   */
  private _rescan() {
    this._close();
    if (this.library.value?.scanStatus) {
      window.dispatchEvent(new ToastEvent('The collection is being scanned'));
      return;
    }
    const work = Promise.all([getJwt(), getServer()]).then(
      async ([jwt, server]) => {
        if (!jwt || !server) throw new Error('not signed in');
        await getRescan(server, jwt);
        return 'Rescan started';
      },
    );
    window.dispatchEvent(
      new ToastEvent('Starting rescan…', {
        pending: work,
        failure: 'The collection could not be rescanned',
      }),
    );
  }

  /* The style switcher: a toggle per style, with an icon. It leaves
     the menu open, so the change shows behind it. */
  private _renderStyles() {
    return html`<div class="toggle-group" role="group" aria-label="Style">
      ${STYLES.map(
        ({ theme, label, icon }) =>
          html`<button
            role="menuitemradio"
            tabindex="-1"
            aria-checked=${this.theme === theme ? 'true' : 'false'}
            aria-label=${label}
            title=${label}
            @click=${() => this._setTheme(theme)}
          >
            ${icon}
          </button>`,
      )}
    </div>`;
  }

  private _restart() {
    this._close();
    this.updates.value?.applyUpdate();
  }

  private _item(
    label: string,
    activate: () => void,
    accel?: string,
    badge = false,
    hint?: string,
  ) {
    return html`<button
      role="menuitem"
      tabindex="-1"
      title=${hint ?? nothing}
      aria-description=${hint ?? nothing}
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
        ${this._renderStyles()}
        <div role="separator"></div>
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
        ${this._item(
          'Open Files…',
          () => this._pick(this.openFiles),
          `${ctrl}+O`,
        )}
        ${this._item(
          'Open Folder…',
          () => this._pick(this.openFolder),
          `Shift+${ctrl}+O`,
        )}
        ${this._item(
          'Rescan Collection',
          () => this._rescan(),
          undefined,
          false,
          RESCAN_HINT,
        )}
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
