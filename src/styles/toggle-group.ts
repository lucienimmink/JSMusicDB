import { css } from 'lit';
import { focusRingInside } from './focus-ring';

/* A row of toggle buttons to choose one of, as AdwToggleGroup: a trough with
   the chosen one raised in it. A skin can also have them linked, apart, or
   with a line under the chosen one: see --toggle-group-* in base.css. Links or
   buttons; aria-current, aria-pressed or aria-checked marks the chosen one. */
export default css`
  .toggle-group {
    display: flex;
    box-sizing: border-box;
    min-height: var(--toggle-group-height);
    padding: var(--toggle-group-padding);
    border-radius: var(--toggle-group-radius);
    background: var(--toggle-group-bg);
    box-shadow: var(--toggle-group-shadow);
    color: var(--text-color);
    > a,
    > button {
      position: relative;
      flex: 1 1 0;
      display: grid;
      place-content: center;
      min-height: 0;
      padding: 0 0.875rem;
      border: 0;
      border-radius: var(--toggle-inner-radius);
      background: var(--toggle-bg);
      box-shadow: var(--toggle-shadow);
      color: inherit;
      font: inherit;
      font-weight: var(--control-weight);
      text-align: center;
      text-decoration: none;
      white-space: nowrap;
      cursor: pointer;
      transition: var(--colour-transition);
      &:hover {
        background: var(--toggle-hover-bg);
        /* also in a menu, whose items may turn another colour */
        color: inherit;
      }
      &:active {
        background: var(--toggle-active-bg);
      }
      & + * {
        margin-inline-start: var(--toggle-group-gap);
        /* the line between two that are not chosen */
        &::before {
          content: '';
          position: absolute;
          inset-block: 20%;
          inset-inline-start: calc(var(--toggle-group-gap) / -2 - 0.5px);
          width: 1px;
          background: var(--toggle-separator);
        }
      }
      &:is([aria-current], [aria-pressed='true'], [aria-checked='true']) {
        z-index: 1;
        border-radius: var(--toggle-selected-radius);
        background: var(--toggle-selected-bg);
        box-shadow: var(--toggle-selected-shadow);
        color: var(--toggle-selected-color);
        &::before,
        & + *::before {
          content: none;
        }
        &::after {
          content: '';
          position: absolute;
          inset-block-end: 0;
          inset-inline: 0;
          width: 1rem;
          height: 3px;
          margin-inline: auto;
          border-radius: 2px;
          background: var(--toggle-selected-line);
        }
      }
      &:first-child {
        border-start-start-radius: var(--toggle-radius);
        border-end-start-radius: var(--toggle-radius);
      }
      &:last-child {
        border-start-end-radius: var(--toggle-radius);
        border-end-end-radius: var(--toggle-radius);
      }
      &:focus-visible {
        z-index: 2;
        ${focusRingInside}
      }
      @media (forced-colors: active) {
        border: 1px solid CanvasText;
        &:is([aria-current], [aria-pressed='true'], [aria-checked='true']) {
          outline: 2px solid Highlight;
          outline-offset: -2px;
        }
      }
    }
    /* the less important one of two: as high, with less room, and not the
       small text that .small is elsewhere */
    &.small {
      font-size: 1rem;
      > button {
        padding-inline: 0.625rem;
      }
    }
  }
`;
