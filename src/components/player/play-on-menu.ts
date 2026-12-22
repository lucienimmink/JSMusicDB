import { css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { PlaybackTarget } from '../../api/node-mp3stream/playback';
import { targetsContext } from '../../services/contexts';
import type { TargetsService } from '../../services/targets-service';
import { ServiceConsumer } from '../../services/service-consumer';
import mainMenu from '../../styles/main-menu';
import { castIcon } from '../icons/cast';
import { checkIcon } from '../icons/check';
import { computerIcon } from '../icons/computer';
import { phoneIcon } from '../icons/phone';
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

/** A device on the network by what it is: the JSMusicDB app on a phone or computer, else something to cast to. */
const targetIcon = (target: PlaybackTarget) =>
  target.type !== 'jsmusicdb'
    ? castIcon
    : target.kind === 'phone'
      ? phoneIcon
      : computerIcon;

/** One place to play: this device, or a device on the network. */
export interface TargetChoice {
  icon: unknown;
  label: string;
  /** undefined for this device. */
  targetId: string | undefined;
  checked: boolean;
  /** Why it can't be chosen. */
  reason?: string;
}

/**
 * Where the music can play, for a menu: this device first, then the
 * devices. Empty while the server has no device.
 */
export const targetChoices = (
  service: TargetsService | undefined,
  track: Track | null | undefined,
): TargetChoice[] => {
  const targets = service?.targets ?? [];
  if (!targets.length) return [];
  const selected = service?.selected;
  return [
    {
      // a computer, or a phone on a narrow screen: the styles pick one
      icon: html`<span class="wide">${computerIcon}</span
        ><span class="narrow">${phoneIcon}</span>`,
      label: 'This device',
      targetId: undefined,
      checked: !selected,
    },
    ...targets.map(target => {
      const reason =
        target.id === service?.controllerId
          ? 'Plays on this device'
          : cannotPlay(target, track);
      return {
        icon: targetIcon(target),
        label: target.name,
        targetId: target.id,
        checked: selected?.id === target.id,
        ...(reason && { reason }),
      };
    }),
  ];
};

/**
 * A menu item for one place to play. `choose` gets it only when it can be
 * chosen: the one that plays now, or one that can play the track.
 */
export const renderTargetChoice = (
  { icon, label, targetId, checked, reason }: TargetChoice,
  choose: (targetId: string | undefined) => void,
) =>
  html`<button
    role="menuitemradio"
    tabindex="-1"
    aria-checked=${String(checked)}
    aria-disabled=${reason && !checked ? 'true' : nothing}
    @click=${() => {
      if (!reason || checked) choose(targetId);
    }}
  >
    <span class="icon" aria-hidden="true">${icon}</span>
    <span class="label">
      <span>${label}</span>
      ${reason ? html`<span class="reason">${reason}</span>` : nothing}
    </span>
    <span class="tick" aria-hidden="true">${checkIcon}</span>
  </button>`;

/** The styles of those items, for the menu around them. */
export const targetChoiceStyles = css`
  .wide,
  .narrow {
    display: contents;
  }
  @media (max-width: 767.98px) {
    .wide {
      display: none;
    }
  }
  @media (min-width: 768px) {
    .narrow {
      display: none;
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
  [role='menuitemradio'][aria-disabled='true'] {
    opacity: 0.5;
    cursor: default;
  }
`;

/**
 * Play on: this device, or a device on the network that node-mp3stream
 * plays on. Shown once the server has a device. On narrow screens it is in
 * the Now playing menu instead.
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
    targetChoiceStyles,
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

  render() {
    const service = this.targets.value;
    const choices = targetChoices(service, this.track);
    this.hidden = choices.length === 0;
    if (!choices.length) return nothing;
    const selected = service?.selected;
    const label = selected ? `Playing on ${selected.name}` : 'Play on';
    const [here, ...devices] = choices;
    const choose = (targetId: string | undefined) => this._choose(targetId);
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
        ${castIcon}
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
        ${renderTargetChoice(here, choose)}
        <div role="separator"></div>
        ${devices.map(choice => renderTargetChoice(choice, choose))}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'play-on-menu': PlayOnMenu;
  }
}
