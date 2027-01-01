import { css } from 'lit';
import { focusRing } from './focus-ring';

/* Sign-in pages in the style of a libadwaita status page with a boxed list
   of entry rows (see boxed-list). */
export default css`
  .login {
    position: fixed;
    inset: 0;
    z-index: 100;
    overflow-y: auto;
    scrollbar-width: var(--scrollbar-width);
    display: grid;
    place-items: center;
    padding: 2rem 1rem;
    box-sizing: border-box;
    background: var(--background);
    color: var(--text-color);
    transition: var(--colour-transition);
  }
  .login-page {
    width: min(100%, 26rem);
    display: grid;
    justify-items: center;
    gap: 0.75rem;
    text-align: center;
  }
  .app-icon {
    display: grid;
    place-items: center;
    width: 6rem;
    aspect-ratio: 1;
    margin-bottom: 0.75rem;
    /* the icon brings its own tile */
    img {
      width: 100%;
      height: 100%;
    }
  }
  h1 {
    margin: 0;
    font-size: 1.75rem;
    font-weight: var(--title-weight);
    line-height: 1.2;
  }
  .description {
    margin: 0;
    opacity: var(--dim-opacity);
  }
  .btn-flat {
    border: 1px solid transparent;
    background-color: transparent;
    color: var(--text-color);
    &:hover {
      background-color: var(--hover-bg);
    }
    &:active {
      background-color: var(--active-bg);
    }
  }
  .info-button {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    color: var(--primary);
    svg {
      width: 1rem;
      height: 1rem;
    }
  }
  /* the "What's this?" dialog */
  dialog {
    --dialog-width: 28rem;
  }
  .info-body {
    padding: 0.5rem 1.5rem 0;
    p {
      margin: 0 0 0.75rem;
    }
    a {
      color: var(--primary);
      text-decoration: none;
      &:hover {
        text-decoration: underline;
      }
    }
  }
  .info-actions {
    display: grid;
    gap: 0.5rem;
    padding: 0.75rem 1.5rem 1.5rem;
    .btn {
      border-radius: 9999px;
      --btn-padding: 0.5rem;
      padding-inline: 1rem;
      text-decoration: none;
      & + .btn {
        margin-left: 0;
      }
    }
  }
  /* dev server only, see utils/login-preview */
  .preview-banner {
    position: fixed;
    inset: 0 0 auto;
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 1rem;
    padding: 0.375rem 1rem;
    background: color-mix(in srgb, var(--primary) 18%, var(--background));
    font-weight: var(--strong-weight);
    transition: var(--colour-transition);
  }
  .alert {
    width: 100%;
    box-sizing: border-box;
    padding: 0.75rem 1rem;
    border-radius: var(--radius-large);
    color: var(--error-color);
    background: rgb(from var(--error-bg) r g b / 15%);
    text-align: start;
  }
  form {
    width: 100%;
    display: grid;
    gap: 1.5rem;
    margin-top: 1rem;
  }
  .hint {
    margin: -0.875rem 0.875rem 0;
    font-size: 0.875rem;
    opacity: var(--dim-opacity);
    text-align: start;
  }
  .get-started {
    margin: 0.5rem 0 0;
  }
  :is(.get-started, .hint) {
    a {
      color: var(--primary);
      font-weight: var(--strong-weight);
      text-decoration: none;
      transition: var(--colour-transition);
      &:hover {
        text-decoration: underline;
      }
      &:focus-visible {
        ${focusRing}
        border-radius: var(--radius-small);
      }
    }
  }
  .actions {
    display: grid;
    justify-items: center;
    gap: 0.5rem;
    .btn + .btn {
      margin-left: 0;
    }
  }
  .btn.pill {
    min-width: 12rem;
    --btn-padding: 0.625rem;
    padding-inline: 2rem;
    border-radius: 9999px;
  }
`;
