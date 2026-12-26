import { css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import mainMenu from '../../styles/main-menu';
import { PopoverMenu } from '../main-menu/popover-menu';
import '../loading-indicator/loading-indicator';
import '../progress-line/progress-line';
import {
  estimateRemaining,
  formatRemaining,
  type ProgressSample,
} from './estimate';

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
  /** What it is at now, on a line of its own that is cut off when too long;
   * empty keeps the line's room, undefined shows no line. */
  @property()
  current: string | undefined;
  /** Where `current` is looked up; stays readable when the name is cut off. */
  @property()
  source: string | undefined;
  /** How long it will still take, at the pace so far; undefined until known. */
  @state()
  private remaining: number | undefined;
  /** The first percentage seen, which the pace is measured from. */
  private first: ProgressSample | undefined;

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
          stroke-width: var(--ring-width);
          stroke-linecap: var(--ring-cap);
          r: calc((16px - var(--ring-width) * 1px) / 2);
        }
        /* with a gap the track is only what is left */
        .track {
          opacity: var(--ring-track-opacity);
          stroke-dasharray: calc(
              100px - min(var(--ring-gap), 1) * var(--done) *
                1px - var(--ring-gap) * 2px
            )
            200px;
          stroke-dashoffset: calc(
            min(var(--ring-gap), 1) * var(--done) * -1px - var(--ring-gap) * 1px
          );
        }
        .bar {
          transition:
            stroke-dashoffset var(--motion-fast) var(--state-easing),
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
        padding: var(--popover-padding);
        /* from the start of the button, where the arrow is */
        position-area: block-end span-inline-end;
        margin-top: calc(6px + 5px * var(--popover-arrow));
        overflow: visible;
      }
      /* half of a square on its corner, with the popover's edge */
      [popover]::before {
        content: '';
        position: absolute;
        top: calc(-7px * var(--popover-arrow));
        inset-inline-start: 11px;
        width: calc(14px * var(--popover-arrow));
        height: calc(14px * var(--popover-arrow));
        rotate: 45deg;
        background: inherit;
        box-shadow: 0 0 0 calc(1px * var(--popover-arrow)) var(--border-colour);
        clip-path: polygon(
          -2px -2px,
          calc(100% + 2px) -2px,
          -2px calc(100% + 2px)
        );
      }
      .title {
        margin: 0;
        font-weight: var(--strong-weight);
      }
      .subtitle,
      .current,
      .estimate {
        margin: 0.25rem 0 0.75rem;
        font-size: 0.875rem;
        opacity: var(--dim-opacity);
      }
      /* one line, whatever the name: the popover keeps its size */
      .current {
        display: flex;
        min-height: 1lh;
        margin-top: -0.5rem;
        white-space: nowrap;
        .name {
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .source {
          flex: none;
          white-space: pre;
        }
      }
      .estimate {
        margin: 0.5rem 0 0;
        font-variant-numeric: tabular-nums;
      }
    `,
  ];

  protected willUpdate(changed: PropertyValues<this>) {
    if (!changed.has('progress')) return;
    if (!this.known) {
      this.first = undefined;
      this.remaining = undefined;
      return;
    }
    const sample = { progress: this.progress!, at: Date.now() };
    // a new run, or the first percentage: measure the pace from here
    if (!this.first || sample.progress < this.first.progress) {
      this.first = sample;
    }
    this.remaining = estimateRemaining(this.first, sample);
  }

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
    return html`<svg
      class="ring"
      viewBox="0 0 16 16"
      aria-hidden="true"
      style="--done: ${done}"
    >
      <circle class="track" cx="8" cy="8" r="6.5" pathLength="100" />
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

  /* How far it is and how long it takes yet, below the bar: the text
     above it stays put as the numbers change. */
  private _renderEstimate() {
    const parts = [
      ...(this.known ? [`${this.progress ?? 0}%`] : []),
      ...(this.remaining === undefined
        ? []
        : [formatRemaining(this.remaining)]),
    ];
    return parts.length
      ? html`<p class="estimate">${parts.join(' · ')}</p>`
      : nothing;
  }

  private _renderCurrent() {
    if (this.current === undefined) return nothing;
    return html`<p class="current">
      ${
        this.current
          ? html`<span class="name" title=${this.current}
                >Now: ${this.current}</span
              >${
                this.source
                  ? html`<span class="source"> · ${this.source}</span>`
                  : nothing
              }`
          : nothing
      }
    </p>`;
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
              ? 'New music shows once it is finished.'
              : 'Your server is looking for new music.')
          }
        </p>
        ${this._renderCurrent()}
        <progress-line
          .value=${this.known ? this.progress : undefined}
          label=${this.heading}
        ></progress-line>
        ${this._renderEstimate()}
      </div>
    `;
  }
}
