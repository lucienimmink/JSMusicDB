import { css } from 'lit';

export default css`
  :host {
    position: relative;
  }
  img,
  .default {
    border-radius: inherit;
    width: 100%;
    height: 100%;
    transition: opacity var(--motion-fast) var(--fade-easing);
    background: var(--background-album-art);
  }
  ::selection {
    background-color: var(--primary);
  }
  p {
    margin: 0;
  }
  img.loading {
    opacity: 0.25;
    filter: blur(5px);
  }
  .transparent {
    background: transparent;
  }
  /* only when it takes a while, as one that comes and goes is a flicker */
  loading-indicator {
    position: absolute;
    inset: 0;
    margin: auto;
    width: clamp(20px, 30%, 48px);
    pointer-events: none;
    animation: appear var(--motion) linear 0.6s both;
  }
  @keyframes appear {
    from {
      opacity: 0;
    }
  }
  /* art that is asked for again: the spinner takes the placeholder's place */
  .default.loading {
    animation: make-way var(--motion) linear 0.6s both;
  }
  @keyframes make-way {
    to {
      stroke-opacity: 0;
    }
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
