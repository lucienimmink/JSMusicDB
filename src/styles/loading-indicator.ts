import { css } from 'lit';

export const loadingIndicator = css`
  :host {
    display: inline-block;
    width: 32px;
    aspect-ratio: 1;
    color: inherit;
  }
  svg {
    display: block;
    width: 100%;
    height: 100%;
    animation: spinner-turn 1.2s linear infinite;
  }
  circle {
    fill: none;
    stroke: currentColor;
    stroke-width: 6;
  }
  .track {
    opacity: 0.15;
  }
  .arc {
    stroke-linecap: round;
    stroke-dasharray: 1 120;
    animation: spinner-arc 1.5s ease-in-out infinite;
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
      stroke-dasharray: 25 120;
    }
  }
`;
