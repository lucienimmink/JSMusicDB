import { css } from 'lit';

export default css`
  ::-moz-selection {
    background-color: var(--primary);
    color: var(--letter-color);
  }
  ::selection {
    background-color: var(--primary);
    color: var(--letter-color);
  }
  dialog {
    border: 0;
    box-shadow: var(--dialog-shadow);
    background: var(--background);
    border: 1px solid var(--border-colour);
    color: var(--text-color);
    padding: 0;
    opacity: 0;
    transition: opacity 0.2s ease-in-out;
    border-radius: var(--radius-large);
    max-width: 95vw;
    outline: none;

    @media (min-width: 768px) {
      min-width: 50vw;
      max-width: 80vw;
    }
    @media (min-width: 1024px) {
      max-width: 55vw;
    }
    h1 {
      font-size: 1.25rem;
      font-weight: 700;
      padding: 1.25rem 1rem 1rem;
      margin: 0;
      background-color: var(--background2);
      border-bottom: 1px solid var(--border-colour);
    }
    table {
      margin: 1rem;
      width: calc(100% - 2rem);
      td {
        padding-bottom: 0.75rem;
        vertical-align: top;
        &.muted {
          padding-bottom: 0;
        }
        &.album-art {
          display: none;
          @media (min-width: 768px) {
            display: table-cell;
          }
          width: 280px;
          vertical-align: middle;
          album-art {
            aspect-ratio: 1 / 1;
            display: block;
            height: 280px;
            border-radius: var(--radius-large);
          }
        }
      }
    }
    footer {
      padding: 1rem;
      background-color: var(--background2);
      border-top: 1px solid var(--border-colour);
    }
    &[open] {
      opacity: 1;
    }
    @starting-style {
      &[open] {
        opacity: 0;
      }
    }
    &::backdrop {
      backdrop-filter: blur(0px) grayscale(0);
      transition: backdrop-filter 0.2s ease-in-out;
    }
    &[open]::backdrop {
      backdrop-filter: blur(5px) grayscale(1);
    }
    @starting-style {
      &[open]::backdrop {
        backdrop-filter: blur(0px) grayscale(0);
      }
    }
  }
`;
