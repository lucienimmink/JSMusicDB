import { css } from 'lit';

/* A plugin's icon (renderPluginIcon), drawn in the text colour. */
export default css`
  .plugin-icon {
    display: inline-block;
    width: 24px;
    aspect-ratio: 1;
    background: currentColor;
    mask: var(--plugin-icon) center / contain no-repeat;
  }
`;
