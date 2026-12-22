import { css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import mainMenu from '../../styles/main-menu';
import { PopoverMenu } from '../main-menu/popover-menu';
import '../loading-indicator/loading-indicator';

/**
 * The collection updating on the server, as GNOME Files shows a running
 * operation: a flat header bar button with a progress ring, which opens a
 * popover with what is going on and a progress bar. Without a percentage
 * from the server, the ring is a spinner (AdwSpinner).
 */
@customElement('scan-progress')
export class ScanProgress extends PopoverMenu {
  /** How far the scan is, 0 to 100; undefined while the server says nothing. */
  @property({ type: Number })
  progress: number | undefined;
  /** What runs, for the popover's title and the button's label. */
  @property()
  heading = 'Updating your collection';
  /** The popover's text below the title; by default the scan's. */
  @property()
  detail: string | undefined;

  static styles = [
    mainMenu,
    css`
      /* in the accent colour, as the progress bar in the popover is */
      .ring,
      loading-indicator {
        color: var(--primary);
        transition: var(--colour-transition);
      }
      .ring {
        display: block;
        width: 18px;
        height: 18px;
        rotate: -90deg;
        circle {
          fill: none;
          stroke: currentColor;
          stroke-width: 3;
        }
        .track {
          opacity: 0.25;
        }
        .bar {
          stroke-linecap: round;
          transition:
            stroke-dashoffset 0.3s ease-out,
            var(--colour-transition);
          @media (prefers-reduced-motion: reduce) {
            transition: none;
          }
        }
      }
      loading-indicator {
        width: 18px;
      }
      [popover] {
        box-sizing: border-box;
        width: 18rem;
        padding: 12px;
      }
      .title {
        margin: 0;
        font-weight: 700;
      }
      .subtitle {
        margin: 0.25rem 0 0.75rem;
        font-size: 0.875rem;
        opacity: var(--dim-opacity);
      }
      /* GtkProgressBar: a thin accent bar on a faint track */
      progress {
        display: block;
        width: 100%;
        height: 6px;
        appearance: none;
        border: 0;
        border-radius: 999px;
        overflow: hidden;
        background: var(--progress-background);
        color: var(--primary);
        &::-webkit-progress-bar {
          background: var(--progress-background);
        }
        &::-webkit-progress-value {
          border-radius: 999px;
          background: var(--primary);
          transition: width 0.3s ease-out;
        }
        &::-moz-progress-bar {
          border-radius: 999px;
          background: var(--primary);
        }
      }
    `,
  ];

  private get known() {
    return typeof this.progress === 'number' && !Number.isNaN(this.progress);
  }

  private get _label() {
    if (!this.known) return this.heading;
    // "Looking up MusicBrainz IDs… 40%", "Updating your collection, 40%"
    const separator = this.heading.endsWith('…') ? ' ' : ', ';
    return `${this.heading}${separator}${this.progress}%`;
  }

  private _ring() {
    if (!this.known) {
      return html`<loading-indicator label=${this._label}></loading-indicator>`;
    }
    const done = Math.min(100, Math.max(0, this.progress ?? 0));
    return html`<svg class="ring" viewBox="0 0 16 16" aria-hidden="true">
      <circle class="track" cx="8" cy="8" r="6.5" />
      <circle
        class="bar"
        cx="8"
        cy="8"
        r="6.5"
        pathLength="100"
        stroke-dasharray="100"
        stroke-dashoffset=${100 - done}
      />
    </svg>`;
  }

  render() {
    return html`
      <button
        class="menu-button"
        popovertarget="scan-progress"
        aria-haspopup="dialog"
        @pointerdown=${() => (this.byPointer = true)}
        @keydown=${() => (this.byPointer = false)}
        aria-label=${this._label}
        title=${this._label}
      >
        ${this._ring()}
      </button>
      <div
        id="scan-progress"
        popover
        role="dialog"
        tabindex="-1"
        aria-labelledby="scan-title"
        @toggle=${this._onToggle}
      >
        <p class="title" id="scan-title">${this.heading}</p>
        <p class="subtitle">
          ${
            this.detail ??
            (this.known
              ? `${this.progress}% done. New music shows once it is finished.`
              : 'Your server is looking for new music.')
          }
        </p>
        <progress
          max="100"
          value=${this.known ? (this.progress ?? 0) : nothing}
          aria-labelledby="scan-title"
        ></progress>
      </div>
    `;
  }
}
