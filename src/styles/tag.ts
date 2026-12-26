import { css } from 'lit';

/* A libadwaita tag: a small neutral pill with a short fact about an item,
   such as where it comes from or how often it was played. Never the accent,
   which marks what plays. */
export default css`
  .tag {
    display: inline-flex;
    align-items: center;
    box-sizing: border-box;
    min-height: 1.375rem;
    padding: 0 0.5rem;
    border: 0;
    border-radius: var(--radius-control);
    background: var(--button-bg);
    color: inherit;
    font: inherit;
    font-size: 0.75rem;
    font-weight: var(--strong-weight);
    line-height: 1;
    white-space: nowrap;
    vertical-align: middle;
    transition: var(--colour-transition);
  }
  button.tag {
    cursor: pointer;
    &:hover {
      background: var(--button-hover-bg);
    }
    &:active {
      background: var(--button-active-bg);
    }
    &:focus-visible {
      outline: 2px solid var(--focus-ring);
      outline-offset: 2px;
    }
  }
  @media (forced-colors: active) {
    .tag {
      border: 1px solid CanvasText;
    }
  }
`;
