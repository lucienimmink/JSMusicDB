import { css } from 'lit';

/* GTK's undershoot: a dashed line along the top or bottom edge of a list that
   has more to scroll to on that side.

   Markup: .undershoot around the scroller, which names its scroll timeline:
   scroll-timeline: --undershoot block. The lines are drawn by the wrapper, as
   what is inside the scroller scrolls along. --undershoot-top moves the top
   line down, below a bar that covers the start of the list.

   A list that fits has no active timeline, so it shows no lines; neither do
   browsers without scroll timelines. */
export default css`
  .undershoot {
    position: relative;
    timeline-scope: --undershoot;
    &::before,
    &::after {
      content: '';
      position: absolute;
      inset-inline: 0;
      z-index: 2;
      block-size: 1px;
      background: repeating-linear-gradient(
        to right,
        var(--undershoot-color) 0 5px,
        transparent 5px 10px
      );
      opacity: 0;
      pointer-events: none;
    }
    &::before {
      top: var(--undershoot-top, 0px);
    }
    &::after {
      bottom: 0;
    }
    /* The ranges run a pixel past the end where the line shows, so its
       animation never finishes there: a finished one would keep the line
       when the list becomes short enough to fit. */
    @supports (timeline-scope: --undershoot) {
      &::before,
      &::after {
        animation: undershoot 1ms linear;
        animation-timeline: --undershoot;
      }
      &::before {
        animation-range: 0% calc(100% + 1px);
      }
      &::after {
        animation-direction: reverse;
        animation-range: calc(0% - 1px) 100%;
      }
    }
  }
  /* on as soon as it scrolls, however long the list is */
  @keyframes undershoot {
    from {
      opacity: 0;
    }
    0.001%,
    to {
      opacity: 1;
    }
  }
`;
