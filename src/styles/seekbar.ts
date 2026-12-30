import { css } from 'lit';
import { focusRing } from './focus-ring';

export default css`
  .progress {
    --track-height: 4px;
    height: 4px;
    overflow: visible;
    background: none;
    &::before {
      content: '';
      position: absolute;
      inset: -6px 0 -4px;
    }
    &::after {
      content: attr(data-hover-time);
      position: absolute;
      bottom: calc(var(--track-height) + 8px);
      left: clamp(
        calc(4ch + 0.5rem),
        var(--hover-x, 0%),
        calc(100% - 4ch - 0.5rem)
      );
      translate: -50% 0;
      padding: 0.25rem 0.5rem;
      border-radius: var(--radius-small);
      background: var(--text-color);
      color: var(--background2);
      font-size: 0.875rem;
      font-variant-numeric: tabular-nums;
      text-align: center;
      white-space: nowrap;
      pointer-events: none;
      opacity: 0;
      transition: opacity var(--motion-fast) var(--state-easing);
    }
  }
  /* The input takes the pointer and the keyboard; the bars below show the
     progress. It covers the bar and the room around it, as ::before does. */
  .progress input[type='range'] {
    position: absolute;
    inset: -6px 0 -4px;
    z-index: 1;
    width: 100%;
    height: auto;
    margin: 0;
    padding: 0;
    appearance: none;
    background: none;
    opacity: 0;
    cursor: pointer;
    /* no thumb: a click anywhere maps to that point of the track */
    &::-webkit-slider-thumb {
      appearance: none;
      width: 0;
      height: 0;
    }
    &::-moz-range-thumb {
      width: 0;
      height: 0;
      border: 0;
    }
  }
  .progress:has(> input:focus-visible) {
    ${focusRing}
  }
  .track {
    position: absolute;
    inset-inline: 0;
    bottom: 0;
    height: var(--track-height);
    overflow: hidden;
    background: var(--progress-background);
    transition: height var(--motion-fast) var(--state-easing);
    &::after {
      content: '';
      position: absolute;
      inset-block: 0;
      left: var(--hover-x, 0%);
      width: 2px;
      translate: -50% 0;
      background: var(--text-color);
      opacity: 0;
      transition: opacity var(--motion-fast) var(--state-easing);
    }
  }
  .progress-bar {
    height: 100%;
    border-radius: 0 var(--radius-control) var(--radius-control) 0;
  }
  @media (hover: hover) {
    .progress:hover {
      --track-height: var(--track-hover-height, 10px);
      .track::after {
        opacity: 1;
      }
    }
    .progress[data-hover-time]:hover::after {
      opacity: 1;
    }
  }
  .seek-handle {
    display: none;
  }
  /* a skin can have it as the sliders of its system: it keeps its height and
     has the handle, which glides along with the bar */
  @container style(--seek: slider) {
    .progress,
    .progress:hover {
      --track-height: var(--seek-track);
      height: var(--track-height);
    }
    /* as high as the handle, to take it anywhere */
    .progress input[type='range'] {
      --over: calc((var(--seek-track) - var(--seek-thumb-height)) / 2);
      inset-block: min(-6px, var(--over)) min(-4px, var(--over));
    }
    .track {
      background: var(--slider-track-color);
    }
    .progress-bar {
      background: var(--slider-fill);
    }
    .progress-buffered-bar {
      background: var(--seek-buffered);
      opacity: 1;
    }
    .seek-handle {
      --half: calc(var(--seek-thumb-width) / 2 + 4px);
      display: block;
      position: absolute;
      inset: 0 calc(-1 * var(--half));
      overflow-x: clip;
      overflow-y: visible;
      pointer-events: none;
      > div {
        position: absolute;
        inset: 0 var(--half);
        transform: translateX(var(--progress-perc, 0%));
        transition: transform 1s linear;
        &[data-jump] {
          transition: transform var(--motion-fast) ease-out;
        }
        &::before {
          content: '';
          position: absolute;
          top: 50%;
          left: 0;
          width: var(--seek-thumb-width);
          height: var(--seek-thumb-height);
          translate: -50% -50%;
          border-radius: var(--slider-thumb-radius);
          background: var(--slider-thumb);
          box-shadow: var(--slider-thumb-shadow);
        }
      }
    }
    @media (hover: hover) {
      .progress:hover {
        --slider-thumb: var(--slider-thumb-hover);
      }
    }
    .progress:active {
      --slider-thumb: var(--slider-thumb-active);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .track,
    .track::after,
    .progress::after {
      transition: none;
    }
  }
`;
