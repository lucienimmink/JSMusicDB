import { css } from 'lit';
import { listHeading } from './list-heading';

export default css`
  /* Sticky headings blend in with the page: frosted glass in its background
     colour, a little see-through so the blur shows, and no shadow */
  .header {
    /* none on headings that scroll along: they have nothing below them, and
       it would only tint the page */
    --glass: calc(var(--heading-glass) * var(--sticky-headings));
    background: rgb(
      from var(--background) r g b /
        calc((100% - 30% * var(--glass)) * var(--sticky-headings))
    );
    backdrop-filter: blur(calc(15px * var(--glass)))
      saturate(calc(1 + var(--glass)));
    transition: var(--colour-transition);
    box-sizing: border-box;
    min-height: 60px;
    border-top: 0;
    /* as wide as the cards below it: inset like them on narrow screens,
       with the text where it was */
    margin-inline: 0.75rem;
    padding: 1.85rem 0.25rem 0;
    @media (min-width: 768px) {
      margin-inline: 0;
      padding-inline: 1rem;
    }
    position: sticky;
    z-index: 1;
    /* Right under the fixed bars, however high a skin makes them. A skin
       without sticky headings has them stick far above the window, so they
       scroll along. */
    top: calc(
      var(--app-top, var(--headerbar-height)) - (1 - var(--sticky-headings)) *
        99999px
    );
    font-size: 1.25rem;
    font-weight: var(--strong-weight);
    /* bottom corners rounded like the cards of tracks below it */
    border-end-start-radius: var(--radius-large);
    border-end-end-radius: var(--radius-large);
    /* A hairline below, only while it is stuck, like libadwaita's header
       bar shade once content scrolls under it. Only an element's
       descendants can query its scroll state, so it is drawn by ::after.
       Browsers without scroll-state queries show no line. */
    container-type: scroll-state;
    &::after {
      content: '';
      position: absolute;
      inset: 0;
      border-bottom: 1px solid transparent;
      border-radius: inherit;
      pointer-events: none;
      transition: var(--colour-transition);
    }
  }
  @container scroll-state(stuck: top) {
    .header::after {
      border-bottom-color: var(--headerbar-shade);
    }
    .virtual-scroll .header::after,
    .album-details .header::after,
    .releases .header::after {
      border-bottom-color: var(--heading-stuck-line, var(--headerbar-shade));
    }
  }
  .virtual-scroll,
  .album-details,
  .releases {
    .header {
      ${listHeading}
      min-height: var(--heading-height, 60px);
      padding-block: 0 var(--heading-gap, 4px);
      border-end-start-radius: var(--heading-radius, var(--radius-large));
      border-end-end-radius: var(--heading-radius, var(--radius-large));
      color: var(--heading-color, var(--text-color));
      font-size: var(--heading-size, 1.25rem);
      font-weight: var(--heading-weight, var(--strong-weight));
    }
  }
  .virtual-scroll {
    .header {
      top: 0;
      transition: none;
      height: auto !important;
      cursor: pointer;
    }
  }
  @media (min-width: 1024px) {
    .album-details .header {
      top: calc(
        var(--app-top, var(--headerbar-height)) + 109px -
          (1 - var(--sticky-headings)) * 99999px
      );
    }
  }
`;
