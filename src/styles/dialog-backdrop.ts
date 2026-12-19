import { css } from 'lit';

/* Behind every modal <dialog>: the page fades to a blurred grey, so the
   focus is on the dialog. */
export default css`
  dialog {
    &::backdrop {
      backdrop-filter: blur(0px) grayscale(0);
      transition:
        backdrop-filter 0.2s ease-in-out,
        overlay 0.2s allow-discrete,
        display 0.2s allow-discrete;
    }
    &[open]::backdrop {
      backdrop-filter: blur(5px) grayscale(1);
    }
    @starting-style {
      &[open]::backdrop {
        backdrop-filter: blur(0px) grayscale(0);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      &::backdrop {
        transition: none;
      }
    }
  }
`;
