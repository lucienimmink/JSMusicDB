import { css } from 'lit';

export default css`
  .modal-wrapper {
    position: fixed;
    inset: 0;
    z-index: 1000;
    transition:
      opacity 1s ease-out,
      display 1s allow-discrete;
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
    backdrop-filter: blur(2px);
    background: var(--background2-seethrough);
    inset: 0;
    z-index: 1000;
  }
  .modal {
    box-sizing: border-box;
    width: 90vw;
    background: var(--background);
    border: 0;
    border-radius: var(--radius-large);
    box-shadow: var(--dialog-shadow);
    color: var(--text-color);
    margin: 5vh auto 0;
    position: relative;
    z-index: 1001;
    @media (min-width: 768px) {
      max-width: 500px;
    }
  }
  .modal-header {
    padding: 0.75rem 1rem;
    h2 {
      height: auto;
      padding: 0;
      min-height: 40px;
      margin-top: 0;
    }
    button {
      position: absolute;
      right: 1rem;
      top: 10px;
      z-index: 1;
    }
  }
  .modal-body {
    padding: 0 1rem 0.75rem;
    a {
      color: var(--primary);
      text-decoration: none;
      &:hover {
        text-decoration: underline;
      }
    }
  }
  .modal-footer {
    padding: 0.25rem 1rem 1rem;
  }
`;
