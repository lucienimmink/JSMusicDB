import { css } from 'lit';

/* The letter bar under the header, as a second libadwaita top bar: one unit
   with the header bar, in its colour, with the shade under both. Flat
   rounded buttons, and the current letter as an accent pill. */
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
    height: var(--headerbar-height);
    margin-block: 0;
    padding: 0 0.5rem 6px;
    list-style: none;
    background-color: var(--headerbar-bg);
    /* a border, not a shadow, so high contrast keeps the line */
    border-bottom: 1px solid var(--headerbar-shade);
    box-shadow: 0 2px 4px var(--headerbar-soft-shade);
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
    app-link:active {
      background-color: color-mix(in oklab, var(--primary), black 15%);
    }
  }
  /* Windows high contrast: the system colours, with the current letter
     selected */
  @media (forced-colors: active) {
    li {
      --letter-color: LinkText;
    }
    app-link:hover {
      outline: 1px solid LinkText;
    }
    .active {
      --letter-color: SelectedItemText;
      app-link,
      app-link:hover {
        forced-color-adjust: none;
        background-color: SelectedItem;
      }
    }
  }
`;
