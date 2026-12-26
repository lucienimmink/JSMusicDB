import { css, html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';

/**
 * A progress bar (GtkProgressBar), in the look of the skin: see --progress-*
 * in base.css. Without a value it moves, as it is not known how far it is.
 */
@customElement('progress-line')
export class ProgressLine extends LitElement {
  @property({ type: Number })
  value: number | undefined;
  @property({ type: Number })
  max = 100;
  @property()
  label = 'Progress';

  static styles = css`
    :host {
      display: block;
      height: var(--progress-height);
    }
    .bar {
      position: relative;
      height: 100%;
      overflow: hidden;
      border-radius: var(--progress-radius);
    }
    .track,
    .fill,
    .stop {
      position: absolute;
    }
    /* below all of it, or only what is left, after a gap */
    .track {
      inset-block: calc((var(--progress-height) - var(--progress-track)) / 2);
      inset-inline: calc(
          var(--progress-split) *
            (var(--done) * 1% + min(var(--done) * 1%, var(--progress-gap)))
        )
        0;
      border-radius: var(--progress-radius);
      background: var(--progress-track-color);
      box-shadow: var(--progress-track-shadow);
    }
    .fill {
      inset-block: 0;
      inset-inline: 0 calc(100% - var(--done) * 1%);
      border-radius: var(--progress-fill-radius);
      background: var(--progress-fill);
      box-shadow: var(--progress-fill-shadow);
      transition: inset-inline var(--motion-fast) var(--state-easing);
    }
    /* where it ends */
    .stop {
      inset: calc((var(--progress-height) - var(--progress-stop)) / 2) 0 auto
        auto;
      width: var(--progress-stop);
      height: var(--progress-stop);
      border-radius: 50%;
      background: var(--primary);
      &:dir(rtl) {
        inset-inline: auto 0;
      }
    }
    .unknown {
      .fill {
        inset-inline: 0 calc(100% - var(--progress-pulse-size));
        background: var(--progress-pulse-fill);
        animation: var(--progress-pulse) infinite;
      }
      .stop {
        display: none;
      }
    }
    /* to the end and back */
    @keyframes progress-bounce {
      to {
        inset-inline: calc(100% - var(--progress-pulse-size)) 0;
      }
    }
    /* from the start to the end, longer on its way */
    @keyframes progress-run {
      from {
        inset-inline: 0 100%;
      }
      50% {
        inset-inline: 25% 15%;
      }
      to {
        inset-inline: 100% 0;
      }
    }
    /* a pattern that repeats every 28px */
    @keyframes progress-stripes {
      from {
        background-position-x: -28px;
      }
      to {
        background-position-x: 0;
      }
    }
    @keyframes progress-fade {
      to {
        opacity: 0.3;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .fill {
        transition: none;
      }
      .unknown .fill {
        inset-inline: 0;
        animation: progress-fade 2s linear infinite alternate;
      }
    }
    @media (forced-colors: active) {
      .track {
        border: 1px solid;
      }
      .fill {
        forced-color-adjust: none;
        background: Highlight;
      }
    }
  `;

  render() {
    const known = typeof this.value === 'number' && !Number.isNaN(this.value);
    const done = known
      ? Math.min(100, Math.max(0, (this.value! / (this.max || 1)) * 100))
      : undefined;
    return html`<div
      class="bar ${known ? '' : 'unknown'}"
      style="--done: ${done ?? 0}"
      role="progressbar"
      aria-label=${this.label}
      aria-valuemin="0"
      aria-valuemax="100"
      aria-valuenow=${ifDefined(done === undefined ? undefined : Math.round(done))}
    >
      <div class="track"></div>
      <div class="stop"></div>
      <div class="fill"></div>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'progress-line': ProgressLine;
  }
}
