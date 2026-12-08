import { css } from 'lit';

/* A libadwaita-style dialog: centred, with a header bar holding the title
   and a round close button, and a full-width response button. */
export default css`
  .modal-wrapper {
    position: fixed;
    inset: 0;
    z-index: 1000;
    display: grid;
    place-items: center;
    padding: 1rem;
    opacity: 1;
    transition:
      opacity 0.2s ease-out,
      display 0.2s allow-discrete;
    @starting-style {
      opacity: 0;
    }
    &[hidden] {
      display: none;
      opacity: 0;
      pointer-events: none;
    }
    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  }
  .modal-backdrop {
    position: absolute;
    inset: 0;
    z-index: 1000;
    background: rgb(0 0 6 / 30%);
  }
  .modal {
    position: relative;
    z-index: 1001;
    box-sizing: border-box;
    width: min(100%, 28rem);
    max-height: calc(100dvh - 2rem);
    overflow-y: auto;
    border-radius: var(--radius-large);
    background: var(--background3);
    box-shadow: var(--dialog-shadow);
    color: var(--text-color);
    transition:
      scale 0.2s ease-out,
      var(--colour-transition);
    @starting-style {
      scale: 0.95;
    }
  }
  .modal-header {
    position: relative;
    display: grid;
    place-items: center;
    min-height: 3rem;
    padding: 0.375rem 3rem;
    h2 {
      margin: 0;
      font-size: 1rem;
      font-weight: 700;
    }
    button {
      position: absolute;
      top: 0.5rem;
      right: 0.5rem;
      display: grid;
      place-items: center;
      width: 2rem;
      height: 2rem;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background-color: var(--button-bg);
      color: var(--text-color);
      cursor: pointer;
      transition: var(--colour-transition);
      &:hover {
        background-color: var(--button-hover-bg);
      }
      &:active {
        background-color: var(--button-active-bg);
      }
      &:focus-visible {
        outline: 2px solid var(--focus-ring);
        outline-offset: 2px;
      }
      svg {
        width: 1rem;
        height: 1rem;
      }
    }
  }
  .modal-body {
    padding: 0 1.5rem;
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
  .modal-footer {
    display: grid;
    gap: 0.5rem;
    padding: 0.75rem 1.5rem 1.5rem;
    .btn {
      border-radius: 9999px;
      padding: 0.5rem 1rem;
      text-decoration: none;
      & + .btn {
        margin-left: 0;
      }
    }
  }
`;
