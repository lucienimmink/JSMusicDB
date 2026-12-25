import { css } from 'lit';

/* The title of a page pushed onto a view (an artist, a letter, search
   results), in the page itself: on wide screens the header bar keeps the
   view switcher instead. Phones show the title in the header bar, so the
   page leaves it out there. Markup: h2.page-title, with an optional
   .page-subtitle inside. */
export default css`
  .page-title {
    flex: 0 0 100%;
    box-sizing: border-box;
    margin: 0;
    padding: 1rem 1rem 0;
    font-size: 1.75rem;
    font-weight: var(--title-weight);
    line-height: 1.2;
    text-align: center;
    overflow-wrap: anywhere;
  }
  .page-subtitle {
    display: block;
    margin-top: 0.25rem;
    font-size: 1rem;
    font-weight: 400;
    opacity: var(--dim-opacity);
  }
  @media (max-width: 575.98px) {
    .page-title {
      display: none;
    }
  }
`;
