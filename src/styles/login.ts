import { css } from 'lit';

/* Sign-in pages in the style of a libadwaita status page with a boxed list
   of entry rows: the row title sits inside the row and moves up once the
   field has focus or a value. */
export default css`
  .login {
    position: fixed;
    inset: 0;
    z-index: 100;
    overflow-y: auto;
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
    border-radius: 28%;
    background: linear-gradient(
      160deg,
      color-mix(in srgb, var(--primary), white 25%),
      color-mix(in srgb, var(--primary), black 15%)
    );
    box-shadow: var(--card-shadow);
    transition: var(--colour-transition);
    img {
      width: 85%;
      height: 85%;
    }
  }
  h1 {
    margin: 0;
    font-size: 1.75rem;
    font-weight: 800;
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
    font-weight: 700;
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
  .boxed-list {
    overflow: hidden;
    border-radius: var(--radius-large);
    background: var(--background3);
    box-shadow: var(--card-shadow);
    text-align: start;
    transition: var(--colour-transition);
  }
  .entry-row {
    position: relative;
    display: block;
    cursor: text;
    transition: var(--colour-transition);
    & + .entry-row {
      border-top: 1px solid var(--border-colour);
    }
    &:hover {
      background-color: var(--hover-bg);
    }
    &:has(input:focus-visible) {
      outline: 2px solid var(--focus-ring);
      outline-offset: -2px;
    }
    &:first-child {
      border-radius: var(--radius-large) var(--radius-large) 0 0;
    }
    &:last-child {
      border-radius: 0 0 var(--radius-large) var(--radius-large);
    }
    input[type] {
      display: block;
      width: 100%;
      min-height: 3.625rem;
      box-sizing: border-box;
      padding: 1.5rem 0.875rem 0.375rem;
      border: 0;
      border-radius: 0;
      background: transparent;
      color: var(--text-color);
      font: inherit;
      outline: none;
    }
    label {
      position: absolute;
      inset-inline-start: 0.875rem;
      top: 50%;
      translate: 0 -50%;
      font-size: 1rem;
      opacity: var(--dim-opacity);
      pointer-events: none;
      transition:
        top 0.2s ease-out,
        translate 0.2s ease-out,
        font-size 0.2s ease-out,
        var(--colour-transition);
    }
    input:focus + label,
    input:not(:placeholder-shown) + label {
      top: 0.5rem;
      translate: 0;
      font-size: 0.8125rem;
    }
    input:focus + label {
      color: var(--primary);
      opacity: 1;
    }
    input:user-invalid + label {
      color: var(--error-color);
      opacity: 1;
    }
    @media (prefers-reduced-motion: reduce) {
      label {
        transition: var(--colour-transition);
      }
    }
  }
  .hint {
    margin: -0.875rem 0.875rem 0;
    font-size: 0.875rem;
    opacity: var(--dim-opacity);
    text-align: start;
  }
  .get-started {
    margin: 0.5rem 0 0;
    a {
      color: var(--primary);
      font-weight: 700;
      text-decoration: none;
      transition: var(--colour-transition);
      &:hover {
        text-decoration: underline;
      }
      &:focus-visible {
        outline: 2px solid var(--focus-ring);
        outline-offset: 2px;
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
    padding: 0.625rem 2rem;
    border-radius: 9999px;
  }
`;
