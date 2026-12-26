import { css } from 'lit';

/* Behind every modal <dialog>: a sheet of frosted glass over the page, so the
   focus is on the dialog; a skin can have it in greys, or without the glass. Only its opacity fades: a blur that changes would be
   worked out again for the whole window, in every frame. */
export default css`
  dialog {
    &::backdrop {
      background: var(--dialog-backdrop-background);
      backdrop-filter: var(--dialog-backdrop-filter);
      opacity: 0;
      transition:
        opacity var(--motion-dialog) var(--fade-easing),
        overlay var(--motion-dialog) allow-discrete,
        display var(--motion-dialog) allow-discrete;
    }
    &[open]::backdrop {
      opacity: 1;
    }
    @starting-style {
      &[open]::backdrop {
        opacity: 0;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      &::backdrop {
        transition: none;
      }
    }
  }
`;
