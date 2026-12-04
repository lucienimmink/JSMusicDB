import { css } from 'lit';

/*
 * Player bar, styled after a libadwaita bottom toolbar:
 * - flat, slightly raised surface with a hairline top border
 * - circular flat buttons, with the play/pause button as a
 *   "suggested-action" (accent filled) circular button
 * - a "heading" title and a dimmed subtitle
 * - a slim, rounded accent progress line that grows on hover
 */
export default css`
  :host {
    --player-accent: var(--primary);
    background: var(--background2-seethrough);
    backdrop-filter: blur(12px) saturate(1.2);
    border-top: 1px solid var(--border-colour);
    box-shadow: 0 -1px 3px rgb(0 0 6 / 5%);
    transition:
      background-color 0.5s ease-in-out,
      color 0.5s ease-in-out;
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

  /* progress: slim accent line along the top edge */
  .progress {
    flex: 0 0 auto;
    height: 4px;
    background: var(--progress-background);
    transition: height 0.15s ease-out;
    &:hover {
      height: 6px;
    }
  }
  .progress-bar {
    height: 100%;
    border-radius: 0 999px 999px 0;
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
    transition: color 0.5s ease-in-out;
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
