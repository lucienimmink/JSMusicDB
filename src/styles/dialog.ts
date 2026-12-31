import { css } from 'lit';
import dialogBackdrop from './dialog-backdrop';
import { flatButton } from './flat-button';

/* opens where it is: it fades in and grows, or shrinks, into place */
const opensInPlace = css`
  opacity: 0;
  scale: var(--dialog-scale);
  transition:
    opacity var(--motion-dialog) var(--open-easing),
    scale var(--motion-dialog) var(--open-easing),
    overlay var(--motion-dialog) allow-discrete,
    display var(--motion-dialog) allow-discrete;
  &[open] {
    opacity: 1;
    scale: 1;
    @starting-style {
      opacity: 0;
      scale: var(--dialog-scale);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

/* a back button has that place when there is one, and the close button its own */
const closeAtStart = css`
  .dialog-header:not(:has(.start button:not(.to-list))) .end {
    grid-area: 1 / 1;
    justify-self: start;
  }
  .dialog-title {
    grid-row: 1;
  }
`;

/* AdwDialog: a modal <dialog> over the window, with a header bar of its own
   and a round close button at its end. On phones it is a bottom sheet, as
   an AdwDialog is there: the width of the screen, at its bottom, with
   rounded top corners, sliding up; a skin can keep it a window there, or let
   it fill the screen. --dialog-width sets its width.
   The dialog closes on Escape, on its close button and, with
   closedby="any", on a click outside it. */
export default css`
  ${dialogBackdrop}
  dialog {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    width: min(
      100% - 2 * var(--dialog-margin),
      var(--dialog-width, 40rem),
      var(--dialog-max-width)
    );
    max-width: none;
    height: var(--dialog-height, fit-content);
    max-height: var(--dialog-max-height);
    padding: 0;
    overflow: hidden;
    border: 0;
    border-radius: var(--radius-dialog);
    background: var(--background);
    color: var(--text-color);
    box-shadow: var(--dialog-shadow);
    ${opensInPlace}
    &:not([open]) {
      display: none;
    }
    &:focus {
      outline: none;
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
        translate var(--motion-dialog) var(--edge-easing),
        overlay var(--motion-dialog) allow-discrete,
        display var(--motion-dialog) allow-discrete;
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

  @media (max-width: 575.98px) {
    /* or a window in the centre, as on a wide screen */
    @container style(--dialog-narrow: window) {
      dialog {
        width: min(
          100% - 2 * var(--dialog-margin),
          var(--dialog-width, 40rem),
          var(--dialog-max-width)
        );
        max-height: var(--dialog-max-height);
        margin: auto;
        border-radius: var(--radius-dialog);
        translate: none;
        ${opensInPlace}
        &[open] {
          translate: none;
          @starting-style {
            translate: none;
          }
        }
      }
    }
    /* or the whole screen */
    @container style(--dialog-narrow: full) {
      dialog {
        height: 100dvh;
        max-height: none;
        padding-block-start: env(safe-area-inset-top, 0px);
        border-radius: 0;
      }
    }
  }

  /* AdwHeaderBar inside the dialog: start, a centred title, end. */
  .dialog-header {
    flex: 0 0 auto;
    display: grid;
    grid-template-columns: var(--dialog-header-columns);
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
    justify-self: var(--title-align);
    text-align: var(--title-align);
  }
  .dialog-content {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    scrollbar-width: var(--scrollbar-width);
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
  /* a skin can have the button that does it first */
  @container style(--alert-action: first) {
    .dialog-footer {
      reading-flow: flex-visual;
      .btn-primary {
        order: -1;
      }
    }
  }
  /* and the close button at the start */
  @container style(--dialog-close: start) {
    ${closeAtStart}
  }
  @media (max-width: 575.98px) {
    @container style(--dialog-close: start-full) {
      ${closeAtStart}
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
