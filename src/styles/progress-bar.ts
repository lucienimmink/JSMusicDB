import { css } from 'lit';

export default css`
  .progress {
    height: 6px;
    cursor: pointer;
    position: relative;
    background: var(--progress-background);
    overflow: hidden;
    .text {
      font-variant-numeric: tabular-nums;
      font-family: inherit;
    }
  }
  .progress-bar {
    background: var(--primary);
    height: 6px;
    position: absolute;
    pointer-events: none;
    width: 100%;
    transform: translateX(calc(-100% + var(--progress-perc, 0%)));
    transition: transform 0.1666666s linear;

    &.paused {
      animation: pulsate-animation 1s infinite;
    }
  }
  .progress-buffered-bar {
    opacity: 0.3;
  }
  @keyframes pulsate-animation {
    0%,
    100% {
      opacity: 0.5;
    }
    50% {
      opacity: 1;
    }
  }
`;
