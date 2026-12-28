import { css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { live } from 'lit/directives/live.js';
import type { PlaybackTarget } from '../../api/node-mp3stream/playback';
import { followContext, targetsContext } from '../../services/contexts';
import type { FollowService } from '../../services/follow-service';
import type { TargetsService } from '../../services/targets-service';
import { ServiceConsumer } from '../../services/service-consumer';
import playerMenu from '../../styles/player-menu';
import { targetChoiceStyles } from '../../styles/target-choice';
import { castIcon } from '../icons/cast';
import { checkIcon } from '../icons/check';
import { computerIcon } from '../icons/computer';
import { dacIcon } from '../icons/dac';
import { phoneIcon } from '../icons/phone';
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
 * A device on the network by what it is: a DAC player, with its device to
 * itself or shared, the JSMusicDB app on a phone or computer, else something
 * to cast to.
 */
export const targetIcon = (target: PlaybackTarget) =>
  target.output
    ? target.output.mode === 'exclusive'
      ? dacIcon
      : speakerIcon
    : target.type !== 'jsmusicdb'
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
  /** What it plays, or how. */
  detail?: string;
  /** Whether a DAC player has its device to itself, when that can be changed. */
  exclusive?: boolean;
  /** It is being changed. */
  switching?: boolean;
}

/** How a DAC player uses its device; nothing for every other target. */
const outputOf = ({
  output,
}: PlaybackTarget): Pick<TargetChoice, 'detail' | 'exclusive'> => {
  if (!output) return {};
  const exclusive = output.mode === 'exclusive';
  const mode = exclusive ? 'Exclusive' : 'Shared';
  return {
    detail: output.problem ? `${mode}. ${output.problem}` : mode,
    ...(output.canSwitch && { exclusive }),
  };
};

/**
 * Where the music can play, for a menu: this device first, then the
 * devices. Empty while the server has no device.
 */
export const targetChoices = (
  service: TargetsService | undefined,
  track: Track | null | undefined,
  following = false,
): TargetChoice[] => {
  const targets = service?.targets ?? [];
  if (!targets.length) return [];
  // following another device, this one's own music plays nowhere
  const selected = service?.selected;
  return [
    {
      // a computer, or a phone on a narrow screen: the styles pick one
      icon: html`<span class="wide">${computerIcon}</span
        ><span class="narrow">${phoneIcon}</span>`,
      label: 'This device',
      targetId: undefined,
      checked: !selected && !following,
    },
    ...targets.map(target => {
      const reason =
        target.id === service?.controllerId
          ? 'Plays on this device'
          : cannotPlay(target, following ? null : track);
      return {
        icon: targetIcon(target),
        label: target.name,
        targetId: target.id,
        checked: selected?.id === target.id && !following,
        ...(reason && { reason }),
        ...outputOf(target),
        ...(service?.switchingId === target.id && { switching: true }),
      };
    }),
  ];
};

/** The devices that play music of their own, to follow one, for a menu. */
export const followChoices = (
  follow: FollowService | undefined,
): TargetChoice[] =>
  (follow?.playing ?? []).map(({ target, title, artist }) => ({
    icon: targetIcon(target),
    label: target.name,
    targetId: target.id,
    checked: follow?.followed?.id === target.id,
    ...(title && { detail: artist ? `${title} • ${artist}` : title }),
  }));

/** Plays the music of this device on `targetId`: it no longer follows another. */
export const playOn = (
  targets: TargetsService | undefined,
  follow: FollowService | undefined,
  targetId: string | undefined,
) => {
  follow?.stop();
  return targets?.select(targetId);
};

/**
 * A menu item for one place to play. `choose` gets it only when it can be
 * chosen: the one that plays now, or one that can play the track. A DAC
 * player that can share its device has a switch after it.
 */
export const renderTargetChoice = (
  choice: TargetChoice,
  choose: (targetId: string | undefined) => void,
  service?: TargetsService,
) => {
  const { icon, label, targetId, checked, reason, detail } = choice;
  const { exclusive, switching = false } = choice;
  const item = html`<button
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
      ${
        (reason ?? detail)
          ? html`<span class="reason">${reason ?? detail}</span>`
          : nothing
      }
    </span>
    <span class="tick" aria-hidden="true">${checkIcon}</span>
  </button>`;
  if (exclusive === undefined || !service || !targetId) return item;
  return html`<div class="place" role="none">
    ${item}
    <input
      type="checkbox"
      class="switch"
      role="menuitemcheckbox"
      tabindex="-1"
      aria-label=${`Exclusive use of ${label}`}
      title=${
        exclusive
          ? 'Exclusive: other programs can’t use it while it plays'
          : 'Shared with other programs'
      }
      .checked=${live(exclusive)}
      ?disabled=${switching}
      @change=${(e: Event) =>
        void service.setOutputMode(
          targetId,
          (e.target as HTMLInputElement).checked ? 'exclusive' : 'shared',
        )}
    />
  </div>`;
};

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
  private readonly follow = new ServiceConsumer(
    this,
    followContext,
    (follow, signal) => {
      const update = () => this.requestUpdate();
      follow.on('playing-change', update, { signal });
      follow.on('followed-change', update, { signal });
      this.requestUpdate();
    },
  );

  static styles = [
    playerMenu,
    targetChoiceStyles,
    css`
      :host(:not([hidden])) {
        display: contents;
      }
      .menu-button.remote {
        color: var(--primary, currentColor);
      }
    `,
  ];

  private _choose(targetId: string | undefined) {
    this._close();
    void playOn(this.targets.value, this.follow.value, targetId);
  }

  render() {
    const service = this.targets.value;
    const follow = this.follow.value;
    const followed = follow?.followed;
    const choices = targetChoices(service, this.track, !!followed);
    const playing = followChoices(follow);
    this.hidden = choices.length === 0;
    if (!choices.length) return nothing;
    const selected = followed ?? service?.selected;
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
        ${devices.map(choice => renderTargetChoice(choice, choose, service))}
        ${
          playing.length
            ? html`<div role="separator"></div>
                <div role="group" aria-labelledby="follow-heading">
                  <div id="follow-heading" class="section-label">
                    Be the remote for
                  </div>
                  ${playing.map(choice =>
                    renderTargetChoice(choice, targetId => {
                      this._close();
                      if (targetId) follow?.follow(targetId);
                    }),
                  )}
                </div>`
            : nothing
        }
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'play-on-menu': PlayOnMenu;
  }
}
