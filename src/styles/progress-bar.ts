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
    /* the player sends the position once a second: the bar glides to it in
       that second, so it moves steadily */
    transition: transform 1s linear;

    &.paused {
      animation: pulsate-animation 1s infinite;
    }
  }
  /* a seek, or what else jumps (see seek-bar.ts), and the buffered part
     move at once instead of in a second */
  .progress-bar[data-jump],
  .progress-buffered-bar {
    transition-duration: 0.2s;
    transition-timing-function: ease-out;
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
