import { css, html, LitElement, nothing } from 'lit';
import { customElement } from 'lit/decorators.js';
import { followContext } from '../../services/contexts';
import { isPlaying } from '../../services/follow-service';
import { ServiceConsumer } from '../../services/service-consumer';
import buttons from '../../styles/buttons';
import controls from '../../styles/controls';
import player from '../../styles/player';
import { timesIcon } from '../icons/times';
import { targetIcon } from './play-on-menu';

/**
 * Nothing plays here, but another device plays or is paused: a slim bar in
 * the place of the player, to follow it. The app shows it while there is one to offer.
 */
@customElement('follow-bar')
export class FollowBar extends LitElement {
  private readonly follow = new ServiceConsumer(
    this,
    followContext,
    (follow, signal) => {
      follow.on('playing-change', () => this.requestUpdate(), { signal });
      this.requestUpdate();
    },
  );

  static styles = [
    buttons,
    controls,
    player,
    css`
      .bar {
        display: flex;
        align-items: center;
        gap: 12px;
        box-sizing: border-box;
        height: 100%;
        padding-inline: 16px 8px;
      }
      .device {
        flex: 0 0 auto;
        display: grid;
        svg {
          inline-size: 1.25rem;
          block-size: 1.25rem;
        }
      }
      .what {
        flex: 1 1 auto;
        min-width: 0;
        line-height: 1.3;
        div {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
      }
      .name {
        font-weight: var(--strong-weight);
      }
      .track {
        font-size: 0.875rem;
        opacity: var(--dim-opacity);
      }
      .follow {
        flex: 0 0 auto;
      }
    `,
  ];

  render() {
    const follow = this.follow.value;
    const offer = follow?.offer;
    if (!offer) return nothing;
    const { target, title, artist } = offer;
    return html`<div class="bar" role="region" aria-label="On another device">
      <span class="device" aria-hidden="true">${targetIcon(target)}</span>
      <div class="what">
        <div class="name">
          ${target.name} ${isPlaying(target) ? 'plays' : 'is paused'}
        </div>
        <div class="track">
          ${title ? (artist ? `${title} • ${artist}` : title) : 'Music'}
        </div>
      </div>
      <button
        class="btn btn-primary btn-small follow"
        aria-label="Follow ${target.name}"
        @click=${() => follow?.follow(target.id)}
      >
        Follow
      </button>
      <div class="controls">
        <button
          class="btn"
          title="Hide"
          aria-label="Hide ${target.name}"
          @click=${() => follow?.dismiss(target.id)}
        >
          ${timesIcon}
        </button>
      </div>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'follow-bar': FollowBar;
  }
}
