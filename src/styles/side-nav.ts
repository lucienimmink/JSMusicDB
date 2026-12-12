import { css } from 'lit';

/* The app's sidebar, a libadwaita .navigation-sidebar: a header bar with the
   app's name and the main menu, a search entry, and labelled rows. The
   current row is neutral, not the accent.

   .docked sits beside the page on wide screens, --nav-width wide, from the
   top of the window to the player. .overlay is AdwOverlaySplitView's
   collapsed sidebar: it slides over the page, which is dimmed behind it. */
export default css`
  .sidebar {
    position: fixed;
    top: 0;
    bottom: 0;
    left: 0;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    color: var(--text-color);
    background: var(--sidebar-bg);
    transition: var(--colour-transition);
    &:focus {
      outline: none;
    }
  }
  .docked {
    top: env(titlebar-area-y, 0);
    width: var(--nav-width);
    border-inline-end: 1px solid var(--sidebar-shade);
    &.player {
      bottom: 80px;
    }
  }
  .overlay {
    z-index: 101;
    width: min(300px, calc(100vw - 56px));
    box-shadow: var(--dialog-shadow);
    visibility: hidden;
    transform: translateX(calc(-100% - 24px));
    transition:
      transform 0.2s ease-out,
      visibility 0s 0.2s,
      var(--colour-transition);
    view-transition-name: full-side-nav-list;
    &.open {
      visibility: visible;
      transform: translateX(0);
      transition:
        transform 0.2s ease-out,
        visibility 0s,
        var(--colour-transition);
    }
    &.dragging {
      visibility: visible;
      transform: translateX(calc((1 - var(--menu-progress)) * (-100% - 24px)));
      transition: none;
    }
  }
  /* AdwOverlaySplitView dims the page under the sidebar; no blur */
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 100;
    background: rgb(0 0 6 / 25%);
    opacity: 0;
    pointer-events: none;
    touch-action: pan-y pinch-zoom;
    transition: opacity 0.2s ease-out;
    &.open {
      opacity: 1;
      pointer-events: auto;
    }
    &.dragging {
      opacity: var(--menu-progress);
      pointer-events: auto;
      transition: none;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .overlay,
    .overlay.open,
    .scrim {
      transition: var(--colour-transition);
    }
  }
  /* the sidebar's header bar: flat, in the sidebar's colour */
  .sidebar-header {
    flex: none;
    display: flex;
    align-items: center;
    gap: 6px;
    height: 50px;
    padding-inline: max(16px, env(titlebar-area-x, 0px)) 7px;
    app-region: drag;
  }
  .sidebar-title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    font-weight: 700;
  }
  form {
    flex: none;
    padding: 0 12px 6px;
  }
  input[type='search'] {
    width: 100%;
    margin: 0;
  }
  ul {
    flex: 1;
    list-style: none;
    margin: 0;
    padding: 6px 0 12px;
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior: contain;
    touch-action: pan-y pinch-zoom;
  }
  /* The column browser needs a wide window. There it takes the place of
     Artists, Albums and Years; narrow screens keep those. */
  li.browse {
    display: none;
  }
  @media (width >= 1024px) {
    li.browse {
      display: list-item;
    }
    .has-browse li.browsable {
      display: none;
    }
  }
  app-link {
    --menu-content-justify: flex-start;
    --menu-padding: 0 12px;
    display: block;
    height: 38px;
    margin: 2px 6px;
    color: var(--text-color);
    border-radius: var(--radius-small);
    &:hover {
      background-color: var(--hover-bg);
    }
    &:active {
      background-color: var(--active-bg);
    }
    &:focus-within {
      outline: 2px solid var(--focus-ring);
      outline-offset: -2px;
    }
    svg {
      flex: none;
      width: 18px;
    }
    span {
      margin-inline-start: 12px;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
  }
  /* .navigation-sidebar: the current row is neutral, not the accent */
  .active app-link {
    font-weight: 700;
    background-color: var(--button-bg);
    &:hover {
      background-color: var(--active-bg);
    }
  }
`;
