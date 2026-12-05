import { css } from 'lit';

/**
 * Dark frosted glass for white text over album art (grid panels, the
 * small-art now-playing text). Tuned through the --panel-info-* properties
 * in base.css.
 */
export default css`
  .frosted-glass {
    background: var(--panel-info-background);
    overflow: hidden;
    isolation: isolate;
    color: white;
    text-shadow: 0 1px 2px rgb(0 0 0 / 0.4);
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.2);
    /* the art behind, blurred and partly see-through */
    &::before {
      content: '';
      position: absolute;
      inset: 0;
      z-index: -1;
      border-radius: inherit;
      backdrop-filter: var(--panel-info-filter);
      opacity: var(--panel-info-opacity);
    }
  }
`;
