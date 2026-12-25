import { css } from 'lit';

/* AdwNavigationSplitView on wide screens, for the playlists page. The
   sidebar is a pane of its own, from the header to the bottom of the
   window, in the secondary sidebar colour, with flat rows and the current one highlighted. The content
   beside it is centred in the room that is left, at most --content-width
   wide.

   Markup: .split-view.undershoot holding nav.sidebar with a .navigation-list of
   app-links, and the content as the sidebar's sibling. Narrow screens are
   left to each page. */
export default css`
  @media (min-width: 768px) {
    .split-view {
      --pane-width: 17rem;
      display: block;
      max-width: none;
      padding: 0;
    }
    .sidebar {
      position: fixed;
      top: var(--app-top, var(--headerbar-height));
      bottom: 0;
      inset-inline-start: 0;
      z-index: 1;
      width: var(--pane-width);
      box-sizing: border-box;
      padding: 1.5rem 0.75rem 6rem;
      overflow-y: auto;
      scroll-timeline: --undershoot block;
      background: var(--secondary-sidebar-bg);
      border-inline-end: 1px solid var(--sidebar-shade);
      transition: var(--colour-transition);
    }
    /* the undershoot's lines, over the edges of the sidebar */
    .split-view::before,
    .split-view::after {
      position: fixed;
      inset-inline: 0 auto;
      width: var(--pane-width);
    }
    .split-view::before {
      top: var(--app-top, var(--headerbar-height));
    }
    .sidebar ~ * {
      margin-inline-start: var(--pane-width);
      padding-block: 1.5rem 3rem;
      padding-inline: max(
        1.5rem,
        calc((100% - var(--pane-width) - var(--content-width, 60rem)) / 2)
      );
    }
    .navigation-list {
      display: grid;
      gap: 0.125rem;
      overflow: visible;
      border-radius: 0;
      background: transparent;
      box-shadow: none;
      > * + * {
        border-top: 0;
      }
      .row {
        min-height: 2.75rem;
        border-radius: var(--radius-medium);
      }
      app-link[current='page'] .row {
        background-color: var(--button-bg);
        font-weight: var(--strong-weight);
      }
    }
  }
`;
