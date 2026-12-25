import { css } from 'lit';
import dialogBackdrop from './dialog-backdrop';
import { flatButton } from './flat-button';

/* AdwDialog: a modal <dialog> over the window, with a header bar of its own
   and a round close button at its end. On phones it is a bottom sheet, as
   an AdwDialog is there: the width of the screen, at its bottom, with
   rounded top corners, sliding up. --dialog-width sets its width.
   The dialog closes on Escape, on its close button and, with
   closedby="any", on a click outside it. */
export default css`
  ${dialogBackdrop}
  dialog {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    width: min(100% - 2rem, var(--dialog-width, 40rem));
    max-width: none;
    height: var(--dialog-height, fit-content);
    max-height: 90dvh;
    padding: 0;
    overflow: hidden;
    border: 0;
    border-radius: var(--radius-dialog);
    background: var(--background);
    color: var(--text-color);
    box-shadow: var(--dialog-shadow);
    opacity: 0;
    scale: 0.95;
    transition:
      opacity 0.2s ease-out,
      scale 0.2s ease-out,
      overlay 0.2s allow-discrete,
      display 0.2s allow-discrete;
    &:not([open]) {
      display: none;
    }
    &[open] {
      opacity: 1;
      scale: 1;
      @starting-style {
        opacity: 0;
        scale: 0.95;
      }
    }
    &:focus {
      outline: none;
    }
    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  }
  /* phones: a bottom sheet */
  @media (max-width: 575.98px) {
    dialog {
      width: 100%;
      max-height: calc(100dvh - 2.5rem);
      margin: auto 0 0;
      border-radius: var(--radius-dialog) var(--radius-dialog) 0 0;
      opacity: 1;
      scale: 1;
      translate: 0 100%;
      transition:
        translate 0.2s ease-out,
        overlay 0.2s allow-discrete,
        display 0.2s allow-discrete;
      &[open] {
        opacity: 1;
        scale: 1;
        translate: 0 0;
        @starting-style {
          opacity: 1;
          scale: 1;
          translate: 0 100%;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        transition: none;
      }
    }
  }

  /* AdwHeaderBar inside the dialog: start, a centred title, end. */
  .dialog-header {
    flex: 0 0 auto;
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 0.5rem;
    min-height: 3rem;
    padding: 0.375rem;
    .start {
      grid-column: 1;
      justify-self: start;
    }
    .end {
      grid-column: 3;
      justify-self: end;
    }
  }
  .dialog-title {
    grid-column: 2;
    margin: 0;
    font-size: 1rem;
    font-weight: var(--strong-weight);
    text-align: center;
  }
  .dialog-content {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  /* the dialog's buttons, below its content: they stay while it scrolls */
  .dialog-footer {
    flex: 0 0 auto;
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.5rem;
    padding: 0.75rem;
    padding-block-end: calc(0.75rem + env(safe-area-inset-bottom, 0px));
    border-block-start: 1px solid var(--border-colour);
  }
  @media (min-width: 576px) {
    .dialog-footer {
      padding-inline: 1.5rem;
    }
  }
  /* the round, flat buttons of a dialog's header bar */
  ${flatButton('.header-button', { round: true, size: '2.25rem' })}
  .header-button {
    svg {
      width: 1.125rem;
      height: 1.125rem;
    }
    &:dir(rtl) .flip {
      scale: -1 1;
    }
  }
  .close-button {
    background-color: var(--button-bg);
    &:hover {
      background-color: var(--button-hover-bg);
    }
    &:active {
      background-color: var(--button-active-bg);
    }
    svg {
      width: 1rem;
      height: 1rem;
    }
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
`;
