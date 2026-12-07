import { css } from 'lit';

export default css`
  .frosted-glass {
    background: var(--panel-info-background);
    backdrop-filter: var(--panel-info-filter);
    overflow: hidden;
    isolation: isolate;
    color: var(--text-color);
    text-shadow: 0 1px 2px light-dark(transparent, rgb(0 0 0 / 0.4));
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.2);
  }
`;
