import { css } from 'lit';

/* The Letters page on narrow screens: every letter as a card in a grid, the
   phone version of the letter bar. */
export default css`
  :host {
    display: block;
  }
  .jumplist {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(4rem, 1fr));
    gap: 0.5rem;
    margin: 0;
    padding: 1rem 0.75rem;
    list-style: none;
    &.player {
      padding-bottom: calc(1rem + 80px);
    }
    @media (pointer: coarse) {
      gap: 0.75rem;
    }
  }
  li {
    --letter-color: var(--text-color);
  }
  app-link {
    display: block;
    aspect-ratio: 1;
    border-radius: var(--radius-medium);
    background-color: var(--background3);
    box-shadow: var(--card-shadow);
    font-size: 1.5rem;
    font-weight: 700;
    text-align: center;
    cursor: pointer;
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
    transition: var(--colour-transition);
    @media (hover: hover) {
      &:hover {
        background-color: var(--hover-bg);
      }
    }
    &:active {
      background-color: var(--active-bg);
    }
  }
  .active {
    --letter-color: var(--background);
    app-link {
      background-color: var(--primary);
    }
  }
  @media (forced-colors: active) {
    li {
      --letter-color: LinkText;
    }
    app-link {
      border: 1px solid LinkText;
    }
    .active {
      --letter-color: SelectedItemText;
      app-link {
        forced-color-adjust: none;
        background-color: SelectedItem;
      }
    }
  }
`;
