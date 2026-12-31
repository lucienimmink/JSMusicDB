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
      /* above a player that is docked */
      bottom: calc(var(--app-bottom, 0px) * (1 - var(--frosted-glass)));
      inset-inline-start: var(--nav-width, 0px);
      z-index: 1;
      width: var(--pane-width);
      box-sizing: border-box;
      padding: 1.5rem 0.75rem 6rem;
      overflow-y: auto;
      scrollbar-width: var(--scrollbar-width);
      scroll-timeline: --undershoot block;
      background: var(--secondary-sidebar-bg);
      border-inline-end: 1px solid var(--sidebar-shade);
      transition: var(--colour-transition);
    }
    /* the undershoot's lines, over the edges of the sidebar */
    .split-view::before,
    .split-view::after {
      position: fixed;
      inset-inline: var(--nav-width, 0px) auto;
      width: var(--pane-width);
    }
    .split-view::after {
      bottom: calc(var(--app-bottom, 0px) * (1 - var(--frosted-glass)));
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
        min-height: var(--list-row-height);
        border-radius: var(--radius-medium);
      }
      app-link[current='page'] .row {
        --dim-opacity: var(--selected-dim-opacity);
        background-color: var(--selected-bg);
        background-image: linear-gradient(
          var(--selected-line),
          var(--selected-line)
        );
        background-repeat: no-repeat;
        background-position: left;
        background-size: 3px 16px;
        &:dir(rtl) {
          background-position: right;
        }
        color: var(--selected-color);
        font-weight: var(--selected-weight);
      }
    }
  }
`;
