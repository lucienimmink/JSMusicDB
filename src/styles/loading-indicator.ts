import { css } from 'lit';

export const loadingIndicator = css`
  :host {
    display: inline-block;
    width: 32px;
    aspect-ratio: 1;
    color: var(--spinner-color);
  }
  svg {
    display: block;
    width: 100%;
    height: 100%;
    animation: spinner-turn var(--spinner-turn) infinite;
    mask: conic-gradient(
      rgb(0 0 0 / calc(1 - 0.85 * var(--spinner-fade))),
      #000
    );
  }
  circle {
    fill: none;
    stroke: currentColor;
    stroke-width: var(--spinner-width);
    r: var(--spinner-radius);
  }
  .track {
    opacity: var(--spinner-track-opacity);
  }
  .arc {
    stroke-linecap: var(--spinner-cap);
    stroke-dasharray: var(--spinner-dash);
    animation: var(--spinner-arc);
  }
  /* lines around the middle: a circle with a wide stroke, cut into dashes */
  .spokes {
    r: var(--spinner-spokes-radius);
    stroke-width: var(--spinner-spokes-width);
    stroke-dasharray: var(--spinner-spokes-dash);
    opacity: var(--spinner-spokes);
  }
  @keyframes spinner-turn {
    to {
      transform: rotate(360deg);
    }
  }
  @keyframes spinner-arc {
    0% {
      stroke-dasharray: 1 120;
      stroke-dashoffset: 0;
    }
    50% {
      stroke-dasharray: 72 120;
      stroke-dashoffset: -28;
    }
    100% {
      stroke-dasharray: 72 120;
      stroke-dashoffset: -99;
    }
  }
  /* with less motion it only turns, slowly, with a fixed arc */
  @media (prefers-reduced-motion: reduce) {
    svg {
      animation-duration: 3s;
    }
    .arc {
      animation: none;
      stroke-dasharray: var(--spinner-still-dash);
    }
  }
`;
