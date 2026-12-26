import { css } from 'lit';

/* AdwExpanderRow: a row of a boxed list that opens to show more, a
   <details class="expander"> with a <summary class="row">. The chevron at
   the end of the row points down while it is open. */
export default css`
  .expander {
    interpolate-size: allow-keywords;
    > summary {
      list-style: none;
      cursor: pointer;
      &::-webkit-details-marker {
        display: none;
      }
      &:hover {
        background-color: var(--hover-bg);
      }
      &:active {
        background-color: var(--active-bg);
      }
      &:focus-visible {
        outline: 2px solid var(--focus-ring);
        outline-offset: -2px;
      }
    }
    .chevron {
      flex: 0 0 auto;
      display: grid;
      opacity: var(--dim-opacity);
      transition: rotate var(--motion-fast) var(--state-easing);
      svg {
        width: 1rem;
        height: 1rem;
      }
      &:dir(rtl) {
        rotate: 180deg;
      }
    }
    &[open] > summary .chevron {
      rotate: 90deg;
    }
    &::details-content {
      block-size: 0;
      overflow-y: clip;
      transition:
        block-size var(--motion-fast) var(--state-easing),
        content-visibility var(--motion-fast) allow-discrete;
    }
    &[open]::details-content {
      block-size: auto;
    }
    @media (prefers-reduced-motion: reduce) {
      .chevron,
      &::details-content {
        transition: none;
      }
    }
  }
`;
