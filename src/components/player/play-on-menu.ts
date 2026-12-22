import { css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { PlaybackTarget } from '../../api/node-mp3stream/playback';
import { targetsContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import mainMenu from '../../styles/main-menu';
import { checkIcon } from '../icons/check';
import { computerIcon } from '../icons/computer';
import { speakerIcon } from '../icons/speaker';
import { PopoverMenu } from '../main-menu/popover-menu';
import type { Track } from '../musicdb';
import { playsOnTarget } from './remote-output';

/** The audio types of the files in the collection, by extension. */
const TYPES: Record<string, string> = {
  mp3: 'audio/mpeg',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  opus: 'audio/opus',
  wav: 'audio/wav',
  aif: 'audio/aiff',
  aiff: 'audio/aiff',
  ape: 'audio/x-ape',
  wv: 'audio/x-wavpack',
  dsf: 'audio/x-dsf',
  dff: 'audio/x-dff',
  wma: 'audio/x-ms-wma',
};

/** Why a device can't play this track; undefined when it can. */
export const cannotPlay = (
  target: PlaybackTarget,
  track: Track | null | undefined,
): string | undefined => {
  if (!target.available) return 'Not available';
  if (!track) return undefined;
  if (!playsOnTarget(track)) return 'A dropped file plays on this device only';
  const extension = track.source?.url.split('.').pop()?.toLowerCase() ?? '';
  const type = TYPES[extension];
  if (!type || !target.formats?.length) return undefined;
  const formats = target.formats.map(format =>
    format.split(';')[0].trim().toLowerCase(),
  );
  // a device that names FLAC by another name still plays it
  const aliases: Record<string, string[]> = {
    'audio/flac': ['audio/x-flac'],
    'audio/mpeg': ['audio/mp3'],
    'audio/mp4': ['audio/m4a', 'audio/x-m4a', 'audio/aac'],
    'audio/wav': ['audio/x-wav', 'audio/wave', 'audio/l16'],
  };
  const names = [type, ...(aliases[type] ?? [])];
  if (formats.some(format => names.includes(format) || format === 'audio/*'))
    return undefined;
  return `Can't play ${extension.toUpperCase()}`;
};

/**
 * Play on: this device, or a device on the network that node-mp3stream
 * plays on. Shown once the server has a device.
 */
@customElement('play-on-menu')
export class PlayOnMenu extends PopoverMenu {
  /** The track that plays: a device that can't play it can't be chosen. */
  @property({ attribute: false })
  track: Track | null = null;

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

  static styles = [
    mainMenu,
    css`
      :host(:not([hidden])) {
        display: contents;
      }
      .menu-button {
        width: var(--menu-button-size, 36px);
        height: var(--menu-button-size, 36px);
        border-radius: 50%;
      }
      .menu-button.remote {
        color: var(--primary, currentColor);
      }
      [popover] {
        text-shadow: none;
      }
      .icon {
        display: flex;
        flex: 0 0 auto;
        margin-inline-end: 12px;
        svg {
          width: 16px;
          height: 16px;
        }
      }
      .label {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
      }
      .reason {
        font-size: 0.8em;
        opacity: 0.7;
      }
      [aria-disabled='true'] {
        opacity: 0.5;
        cursor: default;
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

  private _choose(targetId: string | undefined) {
    this._close();
    void this.targets.value?.select(targetId);
  }

  private _item(
    icon: unknown,
    label: string,
    targetId: string | undefined,
    checked: boolean,
    reason?: string,
  ) {
    return html`<button
      role="menuitemradio"
      tabindex="-1"
      aria-checked=${String(checked)}
      aria-disabled=${reason && !checked ? 'true' : nothing}
      @click=${() => {
        if (!reason || checked) this._choose(targetId);
      }}
    >
      <span class="icon" aria-hidden="true">${icon}</span>
      <span class="label">
        <span>${label}</span>
        ${reason ? html`<span class="reason">${reason}</span>` : nothing}
      </span>
      <span class="tick" aria-hidden="true">${checkIcon}</span>
    </button>`;
  }

  render() {
    const service = this.targets.value;
    const targets = service?.targets ?? [];
    this.hidden = targets.length === 0;
    if (!targets.length) return nothing;
    const selected = service?.selected;
    const label = selected ? `Playing on ${selected.name}` : 'Play on';
    return html`
      <button
        class="menu-button ${selected ? 'remote' : ''}"
        popovertarget="play-on-menu"
        aria-haspopup="menu"
        aria-label=${label}
        title=${label}
        @pointerdown=${() => (this.byPointer = true)}
        @keydown=${() => (this.byPointer = false)}
      >
        ${speakerIcon}
      </button>
      <div
        id="play-on-menu"
        popover
        role="menu"
        tabindex="-1"
        aria-label="Play on"
        @toggle=${this._onToggle}
        @keydown=${this._onKeydown}
      >
        ${this._item(computerIcon, 'This device', undefined, !selected)}
        <div role="separator"></div>
        ${targets.map(target =>
          this._item(
            speakerIcon,
            target.name,
            target.id,
            selected?.id === target.id,
            cannotPlay(target, this.track),
          ),
        )}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'play-on-menu': PlayOnMenu;
  }
}
