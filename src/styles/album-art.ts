import { css } from 'lit';

export default css`
  img,
  .default {
    border-radius: inherit;
    width: 100%;
    height: 100%;
    transition: opacity 0.2s ease-in-out;
    background: var(--background-album-art);
  }
  img {
    object-position: var(--art-position, center);
  }
  ::selection {
    background-color: var(--primary);
  }
  p {
    margin: 0;
  }
  .loading {
    opacity: 0.25;
    filter: blur(5px);
  }
  .transparent {
    background: transparent;
  }
  /* the placeholder: its stroke follows the theme */
  .default {
    fill: none;
    stroke: var(--default-art-color);
    stroke-width: 4;
    stroke-linecap: round;
    stroke-linejoin: round;
    filter: var(--album-art-filter);
    /* in units of its viewBox, 128 high: up, where a label covers the bottom */
    g {
      translate: 0 var(--default-art-shift, 0);
    }
  }
`;
