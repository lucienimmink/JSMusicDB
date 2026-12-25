import { css } from 'lit';

export default css`
  /* Sticky headings blend in with the page: frosted glass in its background
     colour, a little see-through so the blur shows, and no shadow */
  .header {
    background: rgb(
      from var(--background) r g b / calc(100% - 30% * var(--frosted-glass))
    );
    backdrop-filter: var(--panel-info-filter);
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
    top: 49px;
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
  }
  .virtual-scroll {
    .header {
      top: 0;
      color: var(--text-color);
      transition: none;
      height: auto !important;
      cursor: pointer;
    }
  }
  @media (min-width: 1024px) {
    .header {
      top: var(--app-top, 100px);
    }
    .album-details .header {
      top: calc(var(--app-top, 100px) + 109px);
    }
  }
`;
