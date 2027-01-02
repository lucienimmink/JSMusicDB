import { css, html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import type { PlayerService } from '../../services/player-service';
import type { PluginEntry, PluginService } from '../../services/plugin-service';
import playerMenu from '../../styles/player-menu';
import pluginIcon from '../../styles/plugin-icon';
import { usePluginIn } from '../../utils/plugin-window';
import { showApp } from '../../utils/show-app';
import { checkIcon } from '../icons/check';
import { externalLinkIcon } from '../icons/external-link';
import { viewMoreIcon } from '../icons/view-more';
import { isByPointer, openOnRelease } from '../main-menu/context-menu';
import { PopoverMenu } from '../main-menu/popover-menu';
import { renderPluginIcon } from './plugin-icon';
import './plugin-popover';
import { runPluginAction } from './run-action';

interface Item {
  entry: PluginEntry;
  title: string;
  icon?: string;
  run: () => void;
  /** Whether it shows, for what can be on or off. */
  checked?: boolean;
}

/**
 * What plugins add to Now playing, for a plugin that shows the player
 * somewhere else (`host.nowPlayingMenu`): a button when it is one thing, and
 * else a menu. In a window of its own the menu also leads back to the app; with
 * one thing or none, that is there with the right mouse button. Small overlays (`onTop`) open at the button. A large one needs
 * room of that plugin, so this only tells which one was chosen.
 */
@customElement('plugin-menu')
export class PluginMenu extends PopoverMenu {
  @property({ attribute: false })
  plugins?: PluginService;
  @property({ attribute: false })
  player?: PlayerService;
  @query('#plugin-menu')
  protected menu?: HTMLElement;
  /** The id of the plugin that shows this: its own things are not in it. */
  @property({ attribute: false })
  owner = '';
  /** Without it, large overlays are left out. */
  @property({ attribute: false })
  onOverlay?: (key: string | undefined) => void;
  /** The key of the large overlay that shows. */
  @state()
  overlay?: string;

  static styles = [
    playerMenu,
    pluginIcon,
    css`
      .menu-button {
        .plugin-icon {
          width: var(--menu-button-icon, 20px);
        }
        &[aria-pressed='true'] {
          color: var(--primary);
          background-color: var(--active-bg);
        }
      }
      /* opened with the right mouse button: at the pointer */
      .at {
        position: fixed;
        left: var(--at-x, 0);
        top: var(--at-y, 0);
        width: 1px;
        height: 1px;
        pointer-events: none;
        anchor-name: --pointer;
      }
      :host([at-pointer]) #plugin-menu {
        position-anchor: --pointer;
        position-area: block-end span-inline-end;
        margin: 0;
      }
      /* Below or above where it opens, when all of it fits there. In a small
         window it goes over that, with the whole window for it. */
      #plugin-menu {
        max-height: none;
        position-try-order: normal;
        position-try-fallbacks:
          flip-inline,
          flip-block,
          flip-block flip-inline,
          --over;
      }
      @position-try --over {
        position-area: span-all;
        max-height: calc(100% - 12px);
        margin: 6px;
      }
      plugin-popover[popover] {
        position-area: block-start span-inline-start;
        margin: 0 0 6px;
        padding: var(--popover-padding);
      }
    `,
  ];

  private get view() {
    return this.ownerDocument.defaultView ?? window;
  }

  /**
   * Opens for a `contextmenu` event: at the pointer, or at the button for the
   * Menu key. Never the browser's own menu, but with Shift.
   */
  open(e: MouseEvent) {
    if (e.shiftKey) return;
    e.preventDefault();
    const { menu } = this;
    if (!menu || !this.isConnected) return;
    this.byPointer = isByPointer(e);
    this.toggleAttribute('at-pointer', this.byPointer);
    this.style.setProperty('--at-x', `${e.clientX}px`);
    this.style.setProperty('--at-y', `${e.clientY}px`);
    if (this.byPointer) openOnRelease(e, () => menu.showPopover());
    else menu.showPopover();
  }

  private _openSmall(key: string) {
    const popover = this.shadowRoot?.querySelector<HTMLElement>(
      `plugin-popover[data-overlay="${key}"]`,
    );
    popover?.showPopover();
    popover?.focus();
  }

  private _choose(key: string) {
    this.overlay = this.overlay === key ? undefined : key;
    this.onOverlay?.(this.overlay);
  }

  private _run({ entry, run }: Item) {
    usePluginIn(entry.plugin.manifest.id, this.view);
    run();
  }

  render() {
    const others = <T extends { entry: PluginEntry }>(all: T[] = []) =>
      all.filter(({ entry }) => entry.plugin.manifest.id !== this.owner);
    const overlays = others(this.plugins?.nowPlayingOverlays()).filter(
      ({ item }) => item.onTop || this.onOverlay,
    );
    const items: Item[] = [
      ...overlays.map(({ entry, item: { key, title, icon, onTop } }) => ({
        entry,
        title,
        icon,
        run: () => (onTop ? this._openSmall(key) : this._choose(key)),
        ...(!onTop && { checked: this.overlay === key }),
      })),
      ...others(this.plugins?.nowPlayingActions()).map(({ entry, item }) => ({
        entry,
        title: item.title,
        icon: item.icon,
        run: () => void runPluginAction(entry, item, this.player, this.view),
      })),
    ];
    const away = this.ownerDocument !== document;
    if (!items.length && !away) return nothing;
    return html`<span class="at"></span>
      ${items.length > 1 ? this._menuButton() : items.map(item => this._button(item))}
      ${this._menu(items, away)}
      ${overlays
        .filter(({ item }) => item.onTop)
        .map(
          ({ item }) =>
            html`<plugin-popover
              popover
              role="dialog"
              tabindex="-1"
              data-overlay=${item.key}
              aria-label=${item.title}
              .item=${item}
            ></plugin-popover>`,
        )}`;
  }

  private _button(item: Item) {
    return html`<button
      class="menu-button"
      aria-label=${item.title}
      aria-pressed=${item.checked === undefined ? nothing : String(item.checked)}
      title=${item.title}
      @click=${() => this._run(item)}
    >
      ${renderPluginIcon(item.entry, item.icon)}
    </button>`;
  }

  private _menuButton() {
    return html`<button
      class="menu-button"
      popovertarget="plugin-menu"
      aria-haspopup="menu"
      aria-label="More"
      title="More"
      @pointerdown=${() => {
        this.byPointer = true;
        this.removeAttribute('at-pointer');
      }}
      @keydown=${() => {
        this.byPointer = false;
        this.removeAttribute('at-pointer');
      }}
    >
      ${viewMoreIcon}
    </button>`;
  }

  private _menu(items: Item[], away: boolean) {
    return html`<div
      id="plugin-menu"
      popover
      role="menu"
      tabindex="-1"
      aria-label="More"
      @toggle=${this._onToggle}
      @keydown=${this._onKeydown}
    >
      ${
        away
          ? html`<button
              role="menuitem"
              tabindex="-1"
              @click=${() => {
                this._close();
                showApp(this.player?.currentTrack ? '/playing' : undefined);
              }}
            >
              <span class="icon" aria-hidden="true">${externalLinkIcon}</span>
              <span>Open JSMusicDB</span>
            </button>`
          : nothing
      }
      ${away && items.length ? html`<div role="separator"></div>` : nothing}
      ${items.map(
        item =>
          html`<button
            role=${item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
            tabindex="-1"
            aria-checked=${item.checked === undefined ? nothing : String(item.checked)}
            @click=${() => {
              this._close();
              this._run(item);
            }}
          >
            <span class="icon" aria-hidden="true"
              >${renderPluginIcon(item.entry, item.icon)}</span
            >
            <span>${item.title}</span>
            ${
              item.checked === undefined
                ? nothing
                : html`<span class="tick" aria-hidden="true"
                    >${checkIcon}</span
                  >`
            }
          </button>`,
      )}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'plugin-menu': PluginMenu;
  }
}
