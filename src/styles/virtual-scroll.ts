import { css } from 'lit';

export default css`
  ol {
    list-style: none;
    margin: 0 0 20px;
    padding: 0;
    width: 100%;

    li {
      display: block;
      height: 70px !important;
      border-top: 1px solid transparent;
      border-bottom: 1px solid var(--border-colour);
      box-sizing: border-box;
      width: 100%;
      content-visibility: auto;
    }
    /* no line under a heading: only between rows */
    li.header {
      /* a jump to it ends right below the fixed bars */
      scroll-margin-top: var(--app-top, var(--headerbar-height));
      border-bottom-color: transparent;
      /* inset like the cards (see headers.ts), so not the full width */
      inline-size: calc(100% - 1.5rem);
      @media (min-width: 768px) {
        inline-size: 100%;
      }
    }

    /* The rows under a heading form one boxed list. The virtualizer places
       each row on its own, so every row is a slice of the card: the first
       and last round its corners, and each clips its shadow to the card's
       outer edges, so no shadow shows between rows. The virtualizer
       positions rows absolutely, so they stack in DOM order and a heading
       (which has a background) would paint over the shadow of the row
       before it: lift the rows above the headings, which have z-index 1
       (see headers.ts). This stays inside the virtualizer, whose layout
       containment makes it a stacking context, so the pinned heading
       outside it is still drawn over the rows. */
    li.boxed {
      --shadow-room: -1rem;
      z-index: 2;
      inline-size: calc(100% - 1.5rem);
      margin-inline: 0.75rem;
      overflow: hidden;
      background: var(--background3);
      box-shadow: var(--card-shadow);
      clip-path: inset(0 var(--shadow-room));
      transition: var(--colour-transition);
      &.first {
        border-start-start-radius: var(--radius-large);
        border-start-end-radius: var(--radius-large);
        clip-path: inset(var(--shadow-room) var(--shadow-room) 0);
      }
      &.last {
        border-end-start-radius: var(--radius-large);
        border-end-end-radius: var(--radius-large);
        border-bottom-color: transparent;
        clip-path: inset(0 var(--shadow-room) var(--shadow-room));
      }
      &.first.last {
        clip-path: none;
      }
      @media (min-width: 768px) {
        inline-size: 100%;
        margin-inline: 0;
      }
    }

    li.pinned-header {
      position: sticky;
      /* not in sight with a skin without sticky headings: see headers.ts */
      top: calc(
        var(--app-top, var(--headerbar-height)) - (1 - var(--sticky-headings)) *
          99999px
      );
      z-index: 1;
      height: 0 !important;
      border: 0;
      content-visibility: visible;

      /* the list item is what sticks, so its heading's line follows it */
      container-type: scroll-state;
      .header {
        position: relative;
        top: 0;
        container-type: normal;
      }
    }
  }
`;
