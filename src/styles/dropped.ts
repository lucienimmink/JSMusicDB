import { css } from 'lit';

/* Where the audio comes from: a dropped file. A small neutral pill, as a
   libadwaita tag; never the accent, which marks what plays. */
export default css`
  .dropped-chip,
  .dropped-label {
    display: inline-flex;
    align-items: center;
    box-sizing: border-box;
    min-height: 1.375rem;
    padding: 0 0.5rem;
    border: 0;
    border-radius: 9999px;
    background: var(--button-bg);
    color: inherit;
    font: inherit;
    font-size: 0.75rem;
    font-weight: 700;
    line-height: 1;
    white-space: nowrap;
    vertical-align: middle;
    transition: var(--colour-transition);
  }
  .dropped-chip {
    margin-inline-start: 0.375rem;
  }
  button.dropped-label {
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
    .dropped-chip,
    .dropped-label {
      border: 1px solid CanvasText;
    }
  }
`;
