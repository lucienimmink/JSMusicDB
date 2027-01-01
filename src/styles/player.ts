import { css } from 'lit';
import { squareArt } from './square-art';

export default css`
  :host {
    --player-accent: var(--primary);
    /* frosted glass, floating: a card with a hairline edge and the shade of
       a popover. Without the glass, a bar with only a line above it. */
    --player-radius: calc(var(--radius-large) * var(--frosted-glass));
    display: block;
    background: var(--panel-info-background);
    backdrop-filter: var(--panel-info-filter);
    color: var(--text-color);
    text-shadow: 0 1px 2px light-dark(transparent, rgb(0 0 0 / 0.4));
    border: solid var(--headerbar-shade);
    border-width: 1px calc(1px * var(--frosted-glass))
      calc(1px * var(--frosted-glass));
    border-radius: var(--player-radius);
    transition: var(--colour-transition);
  }
  :host::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    border-radius: inherit;
    box-shadow: var(--dialog-shadow);
    opacity: var(--frosted-glass);
    pointer-events: none;
  }
  ::selection {
    background-color: var(--primary);
    color: var(--letter-color);
  }
  audio {
    display: none;
  }
  /* the album art, the full height of the card, then the progress bar along
     the top of the rest, starting next to the art */
  .player {
    display: flex;
    height: 100%;
  }
  .main {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-width: 0;
  }
  /* along the top of the card, to its end: the track is cut along the
     card's rounded corner there (--corner, the corner inside the card's
     border), as it grows down into the card on hover. The time under the
     pointer shows above the bar, outside the card, as everywhere else. */
  .progress {
    --corner: max(0px, var(--player-radius) - 1px);
    flex: 0 0 auto;
    &::before {
      inset: -6px 0 -10px;
    }
    .track {
      top: 0;
      bottom: auto;
      mask:
        linear-gradient(#000 0 0) 0 0 / calc(100% - var(--corner)) 100%
          no-repeat,
        radial-gradient(
          circle at calc(100% - var(--corner)) var(--corner),
          #000 max(0px, var(--corner) - 0.5px),
          transparent var(--corner)
        );
    }
  }
  /* as a slider its handle stays clear of the art and of the corner */
  @container style(--seek: slider) {
    .progress {
      /* half the handle, and the 4px that .seek-handle has for its shadow */
      --room: calc(var(--seek-thumb-width) / 2 + 4px);
      margin-inline: var(--room) max(var(--corner), var(--room));
      /* the track itself starts at the art: before where the handle starts,
         it is filled as the bars are, by their shadow */
      .track {
        left: calc(-1 * var(--room));
        mask: none;
        border-radius: 0 var(--radius-control) var(--radius-control) 0;
        /* the line under the pointer, along the part to seek in */
        &::after {
          left: var(--room);
          width: calc(100% - var(--room));
          translate: none;
          background: linear-gradient(var(--text-color) 0 0) var(--hover-x, 0%)
            0 / 2px 100% no-repeat;
        }
      }
      .progress-bar {
        left: var(--room);
        width: calc(100% - var(--room));
        box-shadow: calc(-1 * var(--room)) 0 var(--slider-fill);
      }
      .progress-buffered-bar {
        box-shadow: calc(-1 * var(--room)) 0 var(--seek-buffered);
      }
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
  /* the art is the card's height, inside its border: larger on wide
     screens (see --player-card in lit-musicdb.ts) */
  .art {
    flex: 0 0 auto;
    display: block;
    width: var(--player-art, 75px);
    height: var(--player-art, 75px);
    overflow: hidden;
    /* the card's corners at its start */
    border-start-start-radius: max(0px, var(--player-radius) - 1px);
    border-end-start-radius: max(0px, var(--player-radius) - 1px);
    .arts {
      height: 100%;
      border-radius: inherit;
    }
    album-art {
      display: block;
      border-radius: inherit;
      height: 100%;
      aspect-ratio: 1 / 1;
    }
    /* opaque: it stays below the new art until that covers it */
    .fade-in {
      z-index: 1;
    }
    .fade-out {
      transition: opacity 0s var(--motion);
    }
  }
  .details {
    color: var(--text-color);
    align-content: center;
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    app-link {
      --primary: currentColor;
      --primary-hover: var(--player-accent);
    }
  }
  .titles {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  h4,
  h5 {
    margin: 0;
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow: hidden;
  }
  /* smaller on phones, so more of a long name fits */
  h4 {
    font-weight: var(--strong-weight);
    font-size: 1.0625rem;
    line-height: 1.25;
    @media (min-width: 576px) {
      font-size: 1.5rem;
    }
  }
  h5 {
    font-weight: 400;
    font-size: 0.9375rem;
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
  .controls {
    flex: 0 0 auto;
    gap: 6px;
    padding-inline-end: 0;
    .btn {
      width: 40px;
      svg,
      .plugin-icon {
        width: 20px;
      }
      &.play {
        width: 48px;
      }
      /* on narrow screens these are in the menu */
      &.lg-up {
        display: none;
        @media (min-width: 768px) {
          display: flex;
        }
      }
    }
    /* on narrow screens Play on is in the menu; it is loaded when turned on */
    play-on-menu {
      &:not(:defined) {
        display: none;
      }
      @media (max-width: 767.98px) {
        display: none;
      }
    }
    now-playing-menu {
      --menu-button-size: 40px;
    }
    /* what plugins add is in the menu, or a skin has it as buttons */
    plugin-overlay-buttons,
    plugin-actions {
      display: none;
    }
    @media (min-width: 768px) {
      @container style(--player-plugins: buttons) {
        plugin-overlay-buttons,
        plugin-actions {
          display: contents;
        }
        now-playing-menu {
          display: none;
        }
      }
    }
  }
  /* on narrow screens closing is in the menu, when there is one */
  .row:has(now-playing-menu) .controls.close {
    @media (max-width: 767.98px) {
      display: none;
    }
  }
  @media (min-width: 576px) {
    .row {
      gap: 16px;
      padding-inline: 16px;
    }
    .controls {
      gap: 8px;
      .btn {
        width: 44px;
        svg,
        .plugin-icon {
          width: 22px;
        }
        &.play {
          width: 52px;
        }
      }
      now-playing-menu {
        --menu-button-size: 44px;
      }
    }
  }
  /* a small panel of a plugin, above its button (plugin-popover.ts) */
  .btn:has(+ plugin-popover:popover-open) {
    anchor-name: --plugin-popover;
  }
  plugin-popover {
    position-anchor: --plugin-popover;
    position-area: block-start;
    position-try-fallbacks: flip-block;
  }
  .error {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    justify-content: center;
    opacity: var(--dim-opacity);
  }
  @container style(--art-grows: playing) {
    album-art {
      ${squareArt}
    }
  }
`;
