import { css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import {
  followContext,
  navigationContext,
  playerContext,
  pluginContext,
  targetsContext,
} from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import { uploadService } from '../../services/upload-service';
import playerMenu from '../../styles/player-menu';
import pluginIcon from '../../styles/plugin-icon';
import { targetChoiceStyles } from '../../styles/target-choice';
import { UploadWatch } from '../../utils/drop/upload-watch';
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
import '../plugins/plugin-popover';
import { runPluginAction } from '../plugins/run-action';
import type { Track } from '../musicdb';

/**
 * The menu of what plays now (view-more-symbolic), on Now playing and on the
 * player bar: everything but play/pause and the buttons of the place itself.
 * On Now playing it shows on narrow screens, in place of the buttons, and the
 * previous and next buttons stay. With `player`, on the player bar, it shows
 * on every screen. On narrow ones it has previous and next, and closing the
 * player. On wide ones those are buttons, as are loving, shuffle and Play on
 * (`has-button`): the menu has what plugins add and uploading, and is away
 * when there is neither. The bar has no room for a plugin's overlay: its item
 * opens Now playing with it, and that of a small one (`onTop`) opens it in a
 * popover at the button.
 * Play on is in it too, as a group, once the server has a device.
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
  /** The track that plays: a device that can't play it can't be chosen. */
  @property({ attribute: false })
  track: Track | null | undefined;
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
  @property({ attribute: false })
  closeLabel = 'Stop and close player';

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
  private readonly targets = new ServiceConsumer(
    this,
    targetsContext,
    (targets, signal) => {
      const update = () => this.requestUpdate();
      targets.on('targets-change', update, { signal });
      targets.on('selected-change', update, { signal });
      this.requestUpdate();
    },
  );
  private readonly follow = new ServiceConsumer(
    this,
    followContext,
    (follow, signal) => {
      const update = () => this.requestUpdate();
      follow.on('playing-change', update, { signal });
      follow.on('followed-change', update, { signal });
      void import('../player/play-on-menu').then(playOn => {
        this.playOn = playOn;
        update();
      });
    },
  );
  /** The places to play: there once Play on is loaded. */
  private playOn: typeof import('../player/play-on-menu') | undefined;
  protected readonly uploads = new UploadWatch(this);

  static styles = [
    playerMenu,
    pluginIcon,
    targetChoiceStyles,
    css`
      .has-button[role='presentation'] {
        display: contents;
      }
      /* the bar has buttons for these; without the host's own box, a menu
         with nothing in it leaves no gap */
      @media (min-width: 768px) {
        :host([player]) {
          display: contents;
          .has-button {
            display: none;
          }
        }
      }
      /* above the button: below it are the views of a phone */
      plugin-popover[popover] {
        position-area: block-start span-inline-start;
        position-try-fallbacks: flip-block;
        margin: 0 0 6px;
        padding: var(--popover-padding);
      }
    `,
  ];

  /** On its button, as when an overlay that it opened closes. */
  focus(options?: FocusOptions) {
    this.button?.focus(options);
  }

  private _toggleOverlay(key: string, open: boolean, onTop: boolean) {
    if (this.player && onTop) {
      const popover = this.shadowRoot?.querySelector<HTMLElement>(
        `plugin-popover[data-overlay="${key}"]`,
      );
      popover?.showPopover();
      popover?.focus();
      return;
    }
    void this.plugins.value?.setOverlay(
      this.player || !open ? key : undefined,
      onTop,
    );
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
    const hasPlugins = overlays.length + actions.length > 0;
    const canUpload =
      uploadService.canUpload && uploadable(this.playlist).length > 0;
    const follow = this.follow.value;
    const { playOn } = this;
    const places =
      playOn?.targetChoices(
        this.targets.value,
        this.track,
        !!follow?.followed,
      ) ?? [];
    const playing = playOn?.followChoices(follow) ?? [];
    const choosePlace = (targetId: string | undefined) =>
      this._choose(() => playOn?.playOn(this.targets.value, follow, targetId));
    return html`
      <button
        class="menu-button ${hasPlugins || canUpload ? '' : 'has-button'}"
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
        <div class="has-button" role="presentation">
          ${
            this.player
              ? html`${this._item(previousIcon, 'Previous track', this.onPrevious)}
                  ${this._item(nextIcon, 'Next track', this.onNext)}
                  <div role="separator"></div>`
              : nothing
          }
          ${this._item(this.loved ? lovedHeartIcon : heartIcon, this.loved ? 'Unlove track' : 'Love track', this.onToggleLoved)}
          ${this._item(randomIcon, 'Shuffle', this.onToggleShuffle, this.shuffled)}
        </div>
        ${
          canUpload
            ? this._item(cloudUploadIcon, 'Upload to collection', () =>
                showUpload(this.playlist),
              )
            : nothing
        }
        <div class="has-button" role="presentation">
          ${
            places.length
              ? html`<div role="separator"></div>
                  <div role="group" aria-labelledby="play-on-heading">
                    <div id="play-on-heading" class="section-label">
                      Play on
                    </div>
                    ${places.map(place => playOn?.renderTargetChoice(place, choosePlace))}
                  </div>`
              : nothing
          }
          ${
            playing.length
              ? html`<div role="separator"></div>
                  <div role="group" aria-labelledby="follow-heading">
                    <div id="follow-heading" class="section-label">
                      Be the remote for
                    </div>
                    ${playing.map(device =>
                      playOn?.renderTargetChoice(device, targetId =>
                        this._choose(
                          () => targetId && follow?.follow(targetId),
                        ),
                      ),
                    )}
                  </div>`
              : nothing
          }
        </div>
        ${
          hasPlugins
            ? html`<div
                role="separator"
                class=${canUpload ? nothing : 'has-button'}
              ></div>`
            : nothing
        }
        ${overlays.map(({ entry, item: { key, title, icon, onTop } }) => {
          const open = plugins?.openOverlay(onTop)?.item.key === key;
          return this._item(
            renderPluginIcon(entry, icon),
            title,
            () => this._toggleOverlay(key, open, onTop),
            this.player ? undefined : open,
          );
        })}
        ${actions.map(({ entry, item: { title, icon, action } }) =>
          this._item(renderPluginIcon(entry, icon), title, () =>
            runPluginAction(title, action, this.playback.value),
          ),
        )}
        ${
          this.player && this.onClose
            ? html`<div class="has-button" role="presentation">
                <div role="separator"></div>
                ${this._item(timesIcon, this.closeLabel, this.onClose)}
              </div>`
            : nothing
        }
      </div>
      ${
        this.player
          ? overlays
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
              )
          : nothing
      }
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'now-playing-menu': NowPlayingMenu;
  }
}
