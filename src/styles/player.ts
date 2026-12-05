import { css } from 'lit';

/*
 * Player bar, styled after a libadwaita bottom toolbar:
 * - flat, slightly raised surface with a hairline top border
 * - circular flat buttons, with the play/pause button as a
 *   "suggested-action" (accent filled) circular button
 * - a "heading" title and a dimmed subtitle
 * - a slim, rounded accent progress line with a buffered bar that grows on
 *   hover, with a position marker and time tooltip under the pointer
 */
export default css`
  :host {
    --player-accent: var(--primary);
    background: var(--background2-seethrough);
    backdrop-filter: blur(12px) saturate(1.2);
    border-top: 1px solid var(--border-colour);
    box-shadow: 0 -1px 3px rgb(0 0 6 / 5%);
  }
  ::-moz-selection {
    background-color: var(--primary);
    color: var(--letter-color);
  }
  ::selection {
    background-color: var(--primary);
    color: var(--letter-color);
  }
  audio {
    display: none;
  }
  .player {
    display: flex;
    flex-direction: column;
    height: 100%;
  }

  /*
   * progress: slim accent line along the top edge. The .progress box keeps
   * its 4px layout height; the visible .track grows upward over the page on
   * hover, so nothing else in the bar moves. --hover-x and data-hover-time
   * are set from the pointer position; everything else here is CSS.
   */
  .progress {
    --track-height: 4px;
    flex: 0 0 auto;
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

  .row {
    display: flex;
    flex-direction: row;
    align-items: center;
    flex: 1 1 auto;
    min-height: 0;
    gap: 12px;
    padding-inline: 12px;
  }

  /* album art: full-height cover, flush with the bar's left and bottom edges */
  .art {
    flex: 0 0 auto;
    align-self: stretch;
    width: 75px;
    margin-inline-start: -12px;
    overflow: hidden;
    album-art {
      display: block;
      width: 100%;
      height: 100%;
      border-radius: inherit;
    }
  }

  /* track title + subtitle */
  .details {
    color: var(--text-color);
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 2px;
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    app-link {
      --primary: currentColor;
      --primary-hover: var(--player-accent);
    }
  }
  h4,
  h5 {
    margin: 0;
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow: hidden;
  }
  h4 {
    font-weight: 700;
    font-size: 1.25rem;
    line-height: 1.25;
    @media (min-width: 576px) {
      font-size: 1.5rem;
    }
  }
  h5 {
    font-weight: 400;
    font-size: 1.0625rem;
    line-height: 1.3;
    opacity: var(--dim-opacity);
    @media (min-width: 576px) {
      font-size: 1.125rem;
    }
    .album-details {
      display: none;
      @media (min-width: 576px) {
        display: inline;
      }
    }
  }

  /* controls: circular buttons (see controls.ts), sized for the bar */
  .controls {
    flex: 0 0 auto;
    gap: 6px;
    padding-inline-end: 0;
    .btn {
      width: 40px;
      svg {
        width: 20px;
      }
      &.play {
        width: 48px;
      }
      /* .controls .btn sets display: flex, which outranks .lg-up */
      &.lg-up {
        display: none;
        @media (min-width: 768px) {
          display: flex;
        }
      }
    }
  }
  @media (min-width: 576px) {
    .row {
      gap: 16px;
      padding-inline: 16px;
    }
    .art {
      margin-inline-start: -16px;
    }
    .controls {
      gap: 8px;
      .btn {
        width: 44px;
        svg {
          width: 22px;
        }
        &.play {
          width: 52px;
        }
      }
    }
  }

  .error {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    justify-content: center;
    opacity: var(--dim-opacity);
  }
`;
