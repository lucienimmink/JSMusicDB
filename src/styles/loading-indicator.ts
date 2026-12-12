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

export const progressSpinner = css`
  .lds-roller {
    display: inline-block;
    position: relative;
    width: 80px;
    height: 80px;
    transform: scale(0.6);
    div {
      animation: lds-roller 1.2s cubic-bezier(0.5, 0, 0.5, 1) infinite;
      transform-origin: 40px 40px;
      &:after {
        content: ' ';
        display: block;
        position: absolute;
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--primary);
        margin: -4px 0 0 -4px;
      }
    }
    div:nth-child(1) {
      animation-delay: -0.036s;
      &:after {
        top: 63px;
        left: 63px;
      }
    }
    div:nth-child(2) {
      animation-delay: -0.072s;
      &:after {
        top: 68px;
        left: 56px;
      }
    }
    div:nth-child(3) {
      animation-delay: -0.108s;
      &:after {
        top: 71px;
        left: 48px;
      }
    }
    div:nth-child(4) {
      animation-delay: -0.144s;
      &:after {
        top: 72px;
        left: 40px;
      }
    }
    div:nth-child(5) {
      animation-delay: -0.18s;
      &:after {
        top: 71px;
        left: 32px;
      }
    }
    div:nth-child(6) {
      animation-delay: -0.216s;
      &:after {
        top: 68px;
        left: 24px;
      }
    }
    div:nth-child(7) {
      animation-delay: -0.252s;
      &:after {
        top: 63px;
        left: 17px;
      }
    }
    div:nth-child(8) {
      animation-delay: -0.288s;
      &:after {
        top: 56px;
        left: 12px;
      }
    }
  }
  .text {
    position: relative;
    top: -55px;
    left: 29px;
    width: 24px;
    text-align: center;
  }
  @keyframes lds-roller {
    0% {
      transform: rotate(0deg);
    }
    100% {
      transform: rotate(360deg);
    }
  }
`;
export const progressBar = css`
  .progress {
    display: flex;
    flex-direction: row;
    align-items: center;
    height: 20px;
    font-size: 0.75rem;
    margin-top: env(titlebar-area-height, 30px);
    width: calc(100vw - env(titlebar-area-width, 0));
  }
  .text {
    width: 50px;
    margin-left: 10px;
    text-align: center;
  }
  .progress-bar {
    height: 6px;
    display: block;
    position: relative;
    width: 100%;
    flex-grow: 1;
    background: var(--background);
    div {
      position: absolute;
      height: 6px;
      left: 0;
      background: var(--primary);
      transition: width 0.1s linear;
    }
  }
`;
