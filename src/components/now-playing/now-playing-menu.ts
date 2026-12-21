import { css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import {
  navigationContext,
  playerContext,
  pluginContext,
} from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import { uploadService } from '../../services/upload-service';
import mainMenu from '../../styles/main-menu';
import pluginIcon from '../../styles/plugin-icon';
import { refreshUploadCapabilities } from '../../utils/drop/upload-capabilities';
import type { Playlist } from '../../utils/player';
import { showUpload, uploadable } from '../drop/upload-action';
import { checkIcon } from '../icons/check';
import { timesIcon } from '../icons/times';
import { cloudUploadIcon } from '../icons/cloudUpload';
import { heartIcon, lovedHeartIcon } from '../icons/heart';
import { nextIcon } from '../icons/next';
import { previousIcon } from '../icons/previous';
import { randomIcon } from '../icons/random';
import { viewMoreIcon } from '../icons/view-more';
import { PopoverMenu } from '../main-menu/popover-menu';
import { renderPluginIcon } from '../plugins/plugin-icon';
import { runPluginAction } from '../plugins/run-action';

/**
 * The menu of what plays now (view-more-symbolic), on Now playing and on the
 * player bar: everything but play/pause and the buttons of the place itself.
 * The styles around it show it on narrow screens, in place of the buttons.
 * Now playing keeps its previous and next buttons there. With `player`, on
 * the player bar, the menu has previous and next, and closing the player;
 * there is no room for a plugin's overlay: its item opens Now playing with it.
 */
@customElement('now-playing-menu')
export class NowPlayingMenu extends PopoverMenu {
  @property({ type: Boolean })
  player = false;
  @property({ type: Boolean })
  loved = false;
  @property({ type: Boolean })
  shuffled = false;
  @property({ attribute: false })
  playlist: Playlist | null | undefined;
  @property({ attribute: false })
  onPrevious?: () => void;
  @property({ attribute: false })
  onNext?: () => void;
  @property({ attribute: false })
  onToggleLoved?: () => void;
  @property({ attribute: false })
  onToggleShuffle?: () => void;
  /** On the player bar: stops playing and puts the player away. */
  @property({ attribute: false })
  onClose?: () => void;

  private readonly playback = new ServiceConsumer(this, playerContext);
  private readonly navigation = new ServiceConsumer(this, navigationContext);
  private readonly plugins = new ServiceConsumer(
    this,
    pluginContext,
    (plugins, signal) => {
      plugins.on('change', () => this.requestUpdate(), { signal });
      this.requestUpdate();
    },
  );
  private stopWatching: (() => void)[] = [];

  static styles = [
    mainMenu,
    pluginIcon,
    css`
      .menu-button {
        width: var(--menu-button-size, 36px);
        height: var(--menu-button-size, 36px);
        border-radius: 50%;
      }
      [popover] {
        text-shadow: none;
      }
      .icon {
        display: flex;
        flex: 0 0 auto;
        margin-inline-end: 12px;
        svg,
        .plugin-icon {
          width: 16px;
          height: 16px;
        }
      }
      .tick {
        display: flex;
        margin-inline-start: auto;
        padding-inline-start: 1.5rem;
        visibility: hidden;
        svg {
          width: 16px;
        }
      }
      [aria-checked='true'] .tick {
        visibility: visible;
      }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    const update = () => this.requestUpdate();
    this.stopWatching = [
      uploadService.on('capabilities', update),
      uploadService.on('change', update),
    ];
    if (!uploadService.capabilities) void refreshUploadCapabilities();
  }
  disconnectedCallback() {
    for (const stop of this.stopWatching) stop();
    this.stopWatching = [];
    super.disconnectedCallback();
  }

  /** On its button, as when an overlay that it opened closes. */
  focus(options?: FocusOptions) {
    this.button?.focus(options);
  }

  private _toggleOverlay(key: string, open: boolean) {
    void this.plugins.value?.setOverlay(this.player || !open ? key : undefined);
    if (this.player) this.navigation.value?.navigate('/playing');
  }

  private _choose(run: (() => unknown) | undefined) {
    this._close();
    void run?.();
  }

  /** An item; with `checked`, one that is on or off. */
  private _item(
    icon: unknown,
    label: string,
    run: (() => unknown) | undefined,
    checked?: boolean,
  ) {
    return html`<button
      role=${checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
      tabindex="-1"
      aria-checked=${checked === undefined ? nothing : String(checked)}
      @click=${() => this._choose(run)}
    >
      <span class="icon" aria-hidden="true">${icon}</span>
      <span>${label}</span>
      ${
        checked === undefined
          ? nothing
          : html`<span class="tick" aria-hidden="true">${checkIcon}</span>`
      }
    </button>`;
  }

  render() {
    const plugins = this.plugins.value;
    const overlays = plugins?.nowPlayingOverlays() ?? [];
    const actions = plugins?.nowPlayingActions() ?? [];
    const open = plugins?.openOverlay()?.item.key;
    const canUpload =
      uploadService.canUpload && uploadable(this.playlist).length > 0;
    return html`
      <button
        class="menu-button"
        popovertarget="now-playing-menu"
        aria-haspopup="menu"
        aria-label="Now playing menu"
        title="Now playing menu"
        @pointerdown=${() => (this.byPointer = true)}
        @keydown=${() => (this.byPointer = false)}
      >
        ${viewMoreIcon}
      </button>
      <div
        id="now-playing-menu"
        popover
        role="menu"
        tabindex="-1"
        aria-label="Now playing menu"
        @toggle=${this._onToggle}
        @keydown=${this._onKeydown}
      >
        ${
          this.player
            ? html`${this._item(previousIcon, 'Previous track', this.onPrevious)}
                ${this._item(nextIcon, 'Next track', this.onNext)}
                <div role="separator"></div>`
            : nothing
        }
        ${this._item(this.loved ? lovedHeartIcon : heartIcon, this.loved ? 'Unlove track' : 'Love track', this.onToggleLoved)}
        ${this._item(randomIcon, 'Shuffle', this.onToggleShuffle, this.shuffled)}
        ${
          canUpload
            ? this._item(cloudUploadIcon, 'Upload to collection', () =>
                showUpload(this.playlist),
              )
            : nothing
        }
        ${
          overlays.length || actions.length
            ? html`<div role="separator"></div>`
            : nothing
        }
        ${overlays.map(({ entry, item: { key, title, icon } }) =>
          this._item(
            renderPluginIcon(entry, icon),
            title,
            () => this._toggleOverlay(key, key === open),
            this.player ? undefined : key === open,
          ),
        )}
        ${actions.map(({ entry, item: { title, icon, action } }) =>
          this._item(renderPluginIcon(entry, icon), title, () =>
            runPluginAction(title, action, this.playback.value),
          ),
        )}
        ${
          this.player && this.onClose
            ? html`<div role="separator"></div>
                ${this._item(timesIcon, 'Stop and close player', this.onClose)}`
            : nothing
        }
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'now-playing-menu': NowPlayingMenu;
  }
}
