import { css } from 'lit';

/* What was searched for, in the results: a tint of the accent behind the
   letters (search-matches.ts). Every component with such text needs it: a
   highlight takes its look from the styles of the shadow root it is in. */
export default css`
  ::highlight(search-match) {
    background-color: color-mix(in srgb, var(--primary) 30%, transparent);
    color: var(--text-color);
  }
  @media (forced-colors: active) {
    ::highlight(search-match) {
      background-color: Mark;
      color: MarkText;
    }
  }
`;
