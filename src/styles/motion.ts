import { css } from 'lit';

/*
 * What comes in and what makes way for it. Transitions rather than keyframes:
 * a track skipped halfway goes back out from where it is.
 *
 * Everything that moves with a change of track takes --motion (base.css),
 * so it moves as one.
 */
export default css`
  .slide-in-up,
  .slide-in-down,
  .slide-out-up,
  .slide-out-down {
    transition:
      translate var(--motion) var(--slide-easing),
      opacity var(--motion) var(--slide-easing);
  }
  .slide-in-up {
    @starting-style {
      translate: 0 30px;
      opacity: 0;
    }
  }
  .slide-in-down {
    @starting-style {
      translate: 0 -30px;
      opacity: 0;
    }
  }
  .slide-out-up {
    translate: 0 -30px;
    opacity: 0;
  }
  .slide-out-down {
    translate: 0 30px;
    opacity: 0;
  }
  .fade-in,
  .fade-out {
    transition: opacity var(--motion) linear;
  }
  .fade-in {
    @starting-style {
      opacity: 0;
    }
  }
  .fade-out {
    opacity: 0;
  }
  /* what leaves and what comes in, in the same place */
  .stack {
    display: grid;
    > * {
      grid-area: 1 / 1;
      min-width: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .slide-in-up,
    .slide-in-down,
    .slide-out-up,
    .slide-out-down,
    .fade-in,
    .fade-out {
      transition: none;
    }
  }
`;
