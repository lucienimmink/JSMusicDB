import { css } from 'lit';

export default css`
  ol {
    list-style: none;
    margin: 0 0 20px;
    padding: 0;
    width: 100%;

    li {
      display: block;
      height: 70px !important;
      border-top: 1px solid transparent;
      border-bottom: 1px solid var(--border-colour);
      box-sizing: border-box;
      width: 100%;
      content-visibility: auto;
    }

    /* One header pinned above the virtualized rows (see findStickyHeader):
       the rows themselves are absolutely positioned, so they can't stick. */
    li.pinned-header {
      position: sticky;
      top: 49px;
      z-index: 1;
      height: 0 !important;
      border: 0;
      content-visibility: visible;

      .header {
        position: relative;
        top: 0;
      }
      @media (min-width: 1024px) {
        top: 100px;
      }
    }
  }
`;
