import { css } from 'lit';

/**
 * What a skin can say about the headings in a list: letters, years and discs.
 * Not about those of a section of a page, such as Recently listened. Each
 * place has its own size for when a skin says nothing, so these have no value
 * in base.css.
 */

/** Declarations: a line at the bottom, and room for one after the text. */
export const listHeading = css`
  display: flex;
  /* wraps, as only then the line of text can be at the bottom */
  flex-wrap: wrap;
  align-items: baseline;
  align-content: end;
  column-gap: 0.3em;
  box-shadow: inset 0 -1px var(--heading-line, transparent);
  &::before {
    content: '';
    order: 1;
    flex: 1;
    align-self: center;
    height: 1px;
    margin-inline-start: 0.25rem;
    background: var(--heading-side-line, transparent);
  }
`;
