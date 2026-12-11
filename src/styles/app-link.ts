import { css } from 'lit';

export default css`
  a {
    display: flex;
    align-items: center;
    align-content: center;
    height: 100%;
    color: var(--primary, default);
    text-decoration: none;
    &:hover {
      color: var(--primary-hover, var(--primary, default));
    }
    &:not([href]) {
      color: var(--text-color, default);
    }
  }
  span {
    width: 100%;
    display: block;
  }
  .inline {
    display: inline;
    span {
      display: inline;
    }
  }
  .flex {
    display: flex;
    width: 100%;
    span {
      display: flex;
    }
  }
  .menu.flex {
    box-sizing: border-box;
    span {
      justify-content: var(--menu-content-justify, flex-start);
    }
  }
  .letter,
  .letter:hover {
    color: var(--letter-color, default);
  }
  .text,
  .text:hover {
    color: var(--text-color, default);
  }
  .menu {
    padding: 15px;
    color: var(--text-color, default);
    @media (min-width: 576px) {
      padding: 21px 0;
    }
  }
  /* The focus ring sits inside the link, as :host clips anything outside.
     A band in the page colour between ring and fill keeps it visible on a
     link filled with the accent colour, such as the current letter. */
  a:focus-visible {
    outline: 2px solid var(--focus-ring);
    outline-offset: -2px;
    box-shadow: inset 0 0 0 4px var(--background);
    border-radius: inherit;
  }
  :host {
    overflow: hidden;
  }
`;
