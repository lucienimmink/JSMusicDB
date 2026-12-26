import { css } from 'lit';
import tag from './tag';

/* Where the audio comes from, as a tag: a dropped file, or another device
   that plays on this one, with an × to take the music over. */
export default css`
  ${tag}
  .dropped-chip,
  .controlled-from {
    margin-inline-start: 0.375rem;
  }
  .controlled-from {
    gap: 0.125rem;
    padding-inline-end: 0.125rem;
  }
  .take-over {
    display: inline-grid;
    place-items: center;
    inline-size: 1.125rem;
    block-size: 1.125rem;
    padding: 0;
    border: 0;
    border-radius: 9999px;
    background: transparent;
    color: inherit;
    cursor: pointer;
    svg {
      inline-size: 0.75rem;
      block-size: 0.75rem;
    }
    &:hover {
      background: var(--button-hover-bg);
    }
    &:active {
      background: var(--button-active-bg);
    }
    &:focus-visible {
      outline: var(--focus-width) solid var(--focus-ring);
      outline-offset: 1px;
    }
  }
`;
