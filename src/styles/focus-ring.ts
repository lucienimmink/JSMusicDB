import { css } from 'lit';

/* The outline of what has the keyboard focus, for in a :focus-visible rule.
   A skin sets how thick it is and how far away, and can have a second line
   against it, on the inside, as Windows has. */

/** Around the element. */
export const focusRing = css`
  outline: var(--focus-width) solid var(--focus-ring);
  outline-offset: var(--focus-offset);
  @container style(--focus-lines: 2) {
    box-shadow: 0 0 0 var(--focus-offset) var(--focus-inner);
  }
`;

/** Inside the element, as in a list. */
export const focusRingInside = css`
  outline: var(--focus-width) solid var(--focus-ring);
  outline-offset: calc(-1 * var(--focus-width));
  @container style(--focus-lines: 2) {
    box-shadow: inset 0 0 0 calc(var(--focus-width) + 1px) var(--focus-inner);
  }
`;
