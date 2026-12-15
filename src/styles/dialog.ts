import { css } from 'lit';

/* AdwDialog: a modal <dialog> over the window, with a header bar of its own
   and a round close button at its end. On phones it fills the screen, as an
   AdwDialog becomes a bottom sheet there. --dialog-width sets its width.
   The dialog closes on Escape, on its close button and, with
   closedby="any", on a click outside it. */
export default css`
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
    border-radius: var(--radius-large);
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
    &::backdrop {
      background: rgb(0 0 6 / 0%);
      transition:
        background-color 0.2s ease-out,
        overlay 0.2s allow-discrete,
        display 0.2s allow-discrete;
    }
    &[open]::backdrop {
      background: rgb(0 0 6 / 30%);
      @starting-style {
        background: rgb(0 0 6 / 0%);
      }
    }
    &:focus {
      outline: none;
    }
    @media (prefers-reduced-motion: reduce) {
      &,
      &::backdrop {
        transition: none;
      }
    }
  }
  /* phones: the whole screen */
  @media (max-width: 575.98px) {
    dialog {
      width: 100%;
      height: 100%;
      max-height: none;
      border-radius: 0;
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
    font-weight: 700;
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
  .header-button {
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: inherit;
    cursor: pointer;
    transition: var(--colour-transition);
    &:hover {
      background-color: var(--hover-bg);
    }
    &:active {
      background-color: var(--active-bg);
    }
    &:focus-visible {
      outline: 2px solid var(--focus-ring);
      outline-offset: 2px;
    }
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
