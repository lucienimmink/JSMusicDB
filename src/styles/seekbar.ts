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
      --track-height: 10px;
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
  @media (prefers-reduced-motion: reduce) {
    .track,
    .track::after,
    .progress::after {
      transition: none;
    }
  }
`;
