import { css } from 'lit';
import { squareArt } from './square-art';
import dialogBackdrop from './dialog-backdrop';
import { focusRing } from './focus-ring';

/* The album art, large, in a modal dialog with what is playing below it. */
export default css`
  ${dialogBackdrop}
  :host {
    display: contents;
  }
  dialog {
    border: 0;
    border-radius: var(--radius-large);
    background: var(--background);
    color: var(--text-color);
    box-shadow: var(--dialog-shadow);
    padding: 0;
    opacity: 0;
    transition: opacity var(--motion) var(--fade-easing);
    outline: none;
    &.album-art-modal {
      background: transparent;
      box-shadow: none;
      /* room for the shadows, which the dialog would otherwise cut off */
      padding: 1.5rem;
      overflow: visible;
    }
    &[open] {
      opacity: 1;
    }
    @starting-style {
      &[open] {
        opacity: 0;
      }
    }
    /* the close button sits in the corner of the art, not of the dialog */
    .wrapper {
      position: relative;
      /* as large as the window has room for, however small the image is: less
         the dialog's padding, and what is playing below it */
      width: min(100vw - 3rem, 100vh - 300px);
    }
    album-art {
      margin-inline: 0;
      display: block;
      width: 100%;
      height: auto;
      max-width: none;
      max-height: none;
      aspect-ratio: 1 / 1;
      /* rounded by itself, so it stays rounded while it morphs from the
         thumbnail too */
      border-radius: var(--radius-large);
      overflow: hidden;
      box-shadow: var(--dialog-shadow);
      cursor: pointer;
    }
    /* the now playing bar and its progress bar, as one rounded card that
       stands out from the album art behind it */
    .bar {
      margin-top: 0.75rem;
      border-radius: var(--radius-large);
      overflow: hidden;
      box-shadow: var(--dialog-shadow);
    }
    .now-playing {
      box-sizing: border-box;
      border-radius: 0;
      margin: 0;
      padding: 0.5rem;
      display: grid;
      grid-template-columns: 40px 1fr 40px;
      justify-content: center;
      align-items: center;
      gap: 1rem;
      .playing {
        display: flex;
        gap: 1rem;
        align-items: center;
        overflow: hidden;
        .title {
          color: var(--primary);
          overflow: hidden;
          white-space: nowrap;
          text-overflow: ellipsis;
        }
      }
      svg {
        width: 1rem;
        min-width: 1rem;
      }
      .controls {
        .btn {
          outline: none;
          border: 0;
          height: 40px;
          width: 40px;
          background-color: transparent;
          color: inherit;
          display: flex;
          justify-content: center;
          align-items: center;
          &:hover {
            color: var(--primary);
            background-color: var(--background3);
          }
          &:focus-visible {
            outline: 2px solid var(--primary);
            outline-offset: 2px;
          }
          &:active,
          &.active {
            background-color: var(--primary-subtle);
            color: var(--primary);
          }
        }
      }
      .time {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        padding-inline-end: var(--radius-small);
        .current {
          color: var(--primary);
        }
      }
    }
    .progress .track {
      border-radius: 0;
    }
    /* the card would cut the handle off */
    .seek-handle {
      display: none;
    }
    /* the seek bar is a slider: with keyboard focus it rings the whole card,
       as the bar itself is too thin to show a ring */
    .progress:focus-visible {
      outline: none;
    }
    .bar:has(.progress:focus-visible) {
      ${focusRing}
    }
    @media (forced-colors: active) {
      .bar {
        border: 1px solid CanvasText;
      }
      .progress-bar {
        forced-color-adjust: none;
        background: Highlight;
      }
      .btn:hover,
      .btn:focus-visible {
        outline: 2px solid ButtonText;
      }
    }
  }
  @media (orientation: landscape) {
    dialog album-art {
      max-width: 90vh;
      max-height: 90vh;
    }
  }
  @media (min-width: 1024px) {
    dialog {
      album-art {
        animation: none;
      }
      .now-playing {
        grid-template-columns: 40px 1fr 95px;
        .title {
          font-size: 1.5rem;
        }
      }
    }
  }
  @container style(--art-grows: page) {
    dialog album-art {
      ${squareArt}
    }
  }
`;
