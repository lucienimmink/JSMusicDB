import { css } from 'lit';

/* Preferences › Playback › Sound: the balance row, and the Equalizer page:
   its presets, a graph of the curve, and the bands as cards side by side,
   scrolling sideways, as Easy Effects has them. In a narrow page the cards
   are a list, one band a row (a container query, no script). */
export default css`
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  [hidden] {
    display: none !important;
  }
  .icon-button {
    display: inline-grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    padding: 0.5rem;
    svg {
      width: 1rem;
      height: 1rem;
    }
  }

  /* the balance: a slider from left to right, with a mark in the centre */
  .balance-row {
    flex-wrap: wrap;
  }
  .balance-control {
    flex: 1 1 12rem;
    display: flex;
    align-items: center;
    input[type='range'] {
      flex: 1;
      margin-inline: 0.5rem;
    }
  }
  /* centred, the reset button keeps its place, so the slider keeps its
     width; it is invisible, and out of the tab order */
  .reset-balance[hidden] {
    display: inline-grid !important;
    visibility: hidden;
  }
  .balance-side {
    font-size: 0.875rem;
    font-weight: var(--strong-weight);
    opacity: var(--dim-opacity);
  }

  .equalizer-page {
    display: grid;
    gap: 1.5rem;
  }
  .preset-row select {
    max-width: 14rem;
    text-overflow: ellipsis;
  }
  .import-notes {
    padding: 0.5rem 0.875rem;
    border-radius: var(--radius-large);
    background: var(--background3);
    font-size: 0.875rem;
    p {
      margin: 0 0 0.25rem;
      font-weight: var(--strong-weight);
    }
    ul {
      margin: 0;
      padding-inline-start: 1.25rem;
    }
  }

  /* the curve: 20 Hz to 20 kHz on a log scale */
  .graph {
    position: relative;
    container-type: inline-size;
    margin: 0;
    padding: 0.5rem 0.5rem 1.5rem;
    border-radius: var(--radius-large);
    background: var(--background3);
    box-shadow: var(--card-shadow);
  }
  .eq-graph {
    display: block;
    width: 100%;
    height: 10rem;
    overflow: visible;
    line,
    path {
      fill: none;
      vector-effect: non-scaling-stroke;
    }
    .grid {
      stroke: var(--border-colour);
      stroke-width: 1;
    }
    .zero {
      stroke: var(--text-color);
      stroke-opacity: 0.35;
    }
    .curve {
      stroke: var(--primary);
      stroke-width: 2.5;
      stroke-linejoin: round;
    }
    .band-curve {
      stroke: var(--primary);
      stroke-width: 1.5;
      stroke-opacity: 0.45;
      stroke-dasharray: 4 3;
    }
  }
  .graph-labels {
    position: absolute;
    inset: auto 0.5rem 0.25rem;
    height: 1rem;
  }
  .graph-range {
    position: absolute;
    top: 0.625rem;
    inset-inline-start: 0.875rem;
    font-size: 0.75rem;
    font-variant-numeric: tabular-nums;
    opacity: var(--dim-opacity);
  }
  .graph-label {
    position: absolute;
    translate: -50%;
    font-size: 0.75rem;
    font-variant-numeric: tabular-nums;
    opacity: var(--dim-opacity);
  }

  @container (max-width: 26rem) {
    .graph-label.minor {
      display: none;
    }
  }

  /* the bands: cards side by side, scrolling sideways */
  .bands-frame {
    container-type: inline-size;
  }
  .bands {
    display: flex;
    gap: 0.75rem;
    margin: 0;
    padding: 0.25rem 0.25rem 0.75rem;
    overflow-x: auto;
    list-style: none;
    scroll-snap-type: x proximity;
    scroll-padding-inline: 0.25rem;
  }
  .band {
    flex: 0 0 8.75rem;
    display: grid;
    align-content: start;
    gap: 0.25rem;
    box-sizing: border-box;
    padding: 0.625rem;
    border-radius: var(--radius-large);
    background: var(--background3);
    box-shadow: var(--card-shadow);
    scroll-snap-align: start;
    transition: var(--colour-transition);
    &:focus-within {
      outline: 2px solid color-mix(in srgb, var(--primary) 50%, transparent);
    }
    &.off > :not(.band-header) {
      opacity: 0.5;
    }
    select,
    input[type='number'] {
      padding: 0.25rem 0.5rem;
      font-size: 0.9375rem;
      font-variant-numeric: tabular-nums;
    }
    .remove {
      justify-self: center;
      margin-top: 0.25rem;
    }
  }
  .band-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.25rem;
  }
  .band-number {
    font-weight: var(--strong-weight);
  }
  .field {
    margin-top: 0.25rem;
    font-size: 0.75rem;
    opacity: var(--dim-opacity);
  }
  /* the gain: an upright slider, up is louder, with its number below */
  .gain {
    display: grid;
    justify-items: center;
    gap: 0.25rem;
    &.unused {
      opacity: 0.5;
    }
    .field {
      justify-self: start;
    }
  }
  /* up and down, with a plain track: 0 is in its middle, so no part of it is
     the filled one */
  .gain-slider[type='range'] {
    writing-mode: vertical-lr;
    direction: rtl;
    width: var(--range-height);
    height: 8rem;
    margin: 0.5rem 0;
    &::-webkit-slider-runnable-track {
      width: 100%;
      height: auto;
      padding: 0;
      background: linear-gradient(
          var(--slider-track-color),
          var(--slider-track-color)
        )
        center / var(--slider-track) 100% no-repeat;
      mask: none;
    }
    &::-webkit-slider-thumb {
      width: var(--slider-thumb-height);
      height: var(--slider-thumb-width);
      margin: 0;
      margin-left: var(--range-room);
      border-image: none;
    }
    &::-moz-range-track {
      width: var(--slider-track);
      height: auto;
    }
    &::-moz-range-progress {
      width: var(--slider-track);
      height: auto;
      background-color: transparent;
    }
    &::-moz-range-thumb {
      width: var(--slider-thumb-height);
      height: var(--slider-thumb-width);
    }
  }
  .no-bands {
    margin: 0;
    padding: 1.5rem;
    border-radius: var(--radius-large);
    background: var(--background3);
    text-align: center;
    opacity: var(--dim-opacity);
  }
  .band-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    .btn + .btn {
      margin-left: 0;
    }
  }

  /* a narrow page: one band a row, with a sideways gain slider */
  @container (max-width: 30rem) {
    .bands {
      flex-direction: column;
      overflow: visible;
      padding: 0;
    }
    .band {
      flex: none;
      grid-template-columns: auto 1fr;
      align-items: center;
      column-gap: 0.75rem;
      .remove {
        grid-column: 1 / -1;
        justify-self: end;
      }
    }
    .band-header {
      grid-column: 1 / -1;
    }
    .field {
      margin: 0;
    }
    .gain {
      grid-column: 1 / -1;
      grid-template-columns: auto 1fr 5rem;
      align-items: center;
      gap: 0.75rem;
      .field {
        order: -1;
      }
    }
    .gain-slider[type='range'] {
      writing-mode: horizontal-tb;
      direction: ltr;
      width: auto;
      height: var(--range-height);
      margin: 0;
      &::-webkit-slider-runnable-track {
        width: auto;
        height: 100%;
        background-size: 100% var(--slider-track);
      }
      &::-webkit-slider-thumb {
        width: var(--slider-thumb-width);
        height: var(--slider-thumb-height);
        margin: 0;
        margin-top: var(--range-room);
      }
      &::-moz-range-track {
        width: auto;
        height: var(--slider-track);
      }
      &::-moz-range-thumb {
        width: var(--slider-thumb-width);
        height: var(--slider-thumb-height);
      }
    }
  }
`;
