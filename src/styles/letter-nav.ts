import { css } from 'lit';

/* The letter bar under the header, as a libadwaita toolbar: the header bar's
   colour, flat rounded buttons, and the current letter as an accent pill. */
export default css`
  ::selection {
    background-color: var(--primary);
    color: var(--background);
  }
  ul {
    display: flex;
    align-items: center;
    gap: 2px;
    box-sizing: border-box;
    height: 50px;
    margin-block: 0;
    padding: 0 0.5rem 6px;
    list-style: none;
    background-color: var(--background2);
    border-bottom: 1px solid var(--border-colour);
    transition: var(--colour-transition);
    view-transition-name: letter-nav-list;
  }
  li {
    flex: 1;
    min-width: 0;
    text-align: center;
    --letter-color: var(--text-color);
  }
  app-link {
    display: block;
    height: 34px;
    border-radius: var(--radius-small);
    font-weight: 700;
    cursor: pointer;
    transition: var(--colour-transition);
    &:hover {
      background-color: var(--hover-bg);
    }
    &:active {
      background-color: var(--active-bg);
    }
  }
  .active {
    --letter-color: var(--background);
    app-link,
    app-link:hover {
      background-color: var(--primary);
    }
  }
`;
