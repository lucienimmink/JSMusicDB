import { css } from 'lit';

/*
 * Seekbar shared by the player bar and the now-playing panel in the album
 * art modal. Use it after styles/progress-bar.ts, with the markup
 * .progress > .track > .progress-bar(s).
 *
 * A slim accent line: the .progress box keeps its 4px layout height and the
 * visible .track grows upward over its surroundings on hover, so nothing else
 * moves. --hover-x and data-hover-time are set from the pointer position by
 * setSeekHover (utils/seekbar.ts); the marker and tooltip are CSS.
 */
export default css`
  .progress {
    --track-height: 4px;
    height: 4px;
    overflow: visible;
    background: none;
    /* a hit area taller than the 4px line */
    &::before {
      content: '';
      position: absolute;
      inset: -6px 0 -4px;
    }
    /* hover time tooltip, sized to its text and kept fully on screen at both
       ends (the clamp leaves room for the widest, HH:mm:ss, text) */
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
      transition: opacity 0.15s ease-out;
    }
  }
  .track {
    position: absolute;
    inset-inline: 0;
    bottom: 0;
    height: var(--track-height);
    overflow: hidden;
    background: var(--progress-background);
    transition: height 0.15s ease-out;
    /* hover position marker */
    &::after {
      content: '';
      position: absolute;
      inset-block: 0;
      left: var(--hover-x, 0%);
      width: 2px;
      translate: -50% 0;
      background: var(--text-color);
      opacity: 0;
      transition: opacity 0.15s ease-out;
    }
  }
  .progress-bar {
    height: 100%;
    border-radius: 0 999px 999px 0;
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
  @media (prefers-reduced-motion: reduce) {
    .track,
    .track::after,
    .progress::after {
      transition: none;
    }
  }
`;
