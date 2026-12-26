import { css } from 'lit';

/* A row of linked toggle buttons, as GTK's .linked: flush, with a thin line
   of the surface between them, and only the outer corners rounded. The
   chosen one is filled. Links or buttons; aria-current, aria-pressed or
   aria-checked marks the chosen one. */
export default css`
  .toggle-group {
    display: flex;
    gap: 1px;
    color: var(--text-color);
    > a,
    > button {
      flex: 1 1 0;
      padding: 0.375rem 0.875rem;
      border: 0;
      border-radius: 0;
      background: var(--button-bg);
      box-shadow: inset 0 0 0 1px var(--button-border);
      color: inherit;
      font: inherit;
      font-weight: var(--control-weight);
      text-align: center;
      text-decoration: none;
      white-space: nowrap;
      cursor: pointer;
      transition: var(--colour-transition);
      &:first-child {
        border-start-start-radius: var(--radius-button);
        border-end-start-radius: var(--radius-button);
      }
      &:last-child {
        border-start-end-radius: var(--radius-button);
        border-end-end-radius: var(--radius-button);
      }
      &:hover {
        background: var(--button-hover-bg);
        /* also in a menu, whose items may turn another colour */
        color: inherit;
      }
      &:active {
        background: var(--button-active-bg);
      }
      &:is([aria-current], [aria-pressed='true'], [aria-checked='true']) {
        background: var(--toggle-selected-bg);
        color: var(--toggle-selected-color);
      }
      &:focus-visible {
        outline: 2px solid var(--focus-ring);
        outline-offset: -2px;
      }
      @media (forced-colors: active) {
        border: 1px solid CanvasText;
        &:is([aria-current], [aria-pressed='true'], [aria-checked='true']) {
          outline: 2px solid Highlight;
          outline-offset: -2px;
        }
      }
    }
    &.small > button {
      padding-inline: 0.625rem;
      font-size: 0.875rem;
    }
  }
`;
