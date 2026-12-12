import { css } from 'lit';

export default css`
  /* --app-top is the height of the fixed bars above the page: the header,
     and on wide screens the letter bar. Pages offset their sticky headers by
     it. Without the letter bar (the column browser is on, or open) it is
     the header only. */
  main {
    --app-top: 50px;
    /* the docked sidebar beside the page, or none while it is an overlay */
    --nav-width: 0px;
    touch-action: pan-y pinch-zoom;
    @media (min-width: 1024px) {
      --app-top: 100px;
      &:not(.playing) {
        --nav-width: 220px;
      }
    }
  }
  main.no-letter-nav {
    --app-top: 50px;
    > letter-nav {
      display: none;
    }
  }
  main-header {
    height: 50px;
    margin: 0;
    padding: 0;
    position: fixed;
    left: max(env(titlebar-area-x, 0px), var(--nav-width));
    right: 0;
    top: env(titlebar-area-y, 0);
    z-index: 4;
    view-transition-name: main-header;
  }
  /* with the letter bar below it, that bar casts the header's shade */
  @media (min-width: 1024px) {
    main:not(.no-letter-nav) > main-header {
      --main-header-shadow: none;
    }
  }
  letter-nav {
    position: fixed;
    inset-inline: var(--nav-width) 0;
    top: 50px;
    z-index: 2;
    display: none;
    view-transition-name: letter-nav;
    @media (min-width: 1024px) {
      display: block;
    }
  }
  side-nav {
    display: none;
    &[full] {
      display: block;
    }
    @media (min-width: 1024px) {
      main:not(.playing) > & {
        display: block;
      }
    }
  }
  #outlet {
    margin-top: 50px;
    display: block;
    padding-bottom: 50px;
    min-height: calc(100vh - 100px);
    &.player {
      padding-bottom: 90px;
    }
    @media (min-width: 1024px) {
      margin-top: var(--app-top);
      margin-left: var(--nav-width);
      min-height: calc(100vh - var(--app-top) - 50px);
      &.player {
        min-height: calc(100vh - var(--app-top) - 90px);
      }
    }
  }
  /* The column browser fills the height between the header and the player,
     so its columns and playlist scroll on their own. */
  #outlet.browse {
    --browse-height: calc(100dvh - 50px);
    height: var(--browse-height);
    min-height: 0;
    padding-bottom: 0;
    box-sizing: border-box;
    &.player {
      --browse-height: calc(100dvh - 130px);
    }
    @media (min-width: 1024px) {
      min-height: 0;
      &.player {
        min-height: 0;
      }
    }
  }
  lit-player {
    position: fixed;
    inset-inline: 0;
    bottom: 0;
    /* 1px border + 4px progress bar + 75px row */
    height: 80px;
    box-sizing: border-box;
    z-index: 2;
    view-transition-name: player;
  }
  track-info-modal {
    position: fixed;
    z-index: 5;
  }
  .loading-wrapper {
    background: var(--background);
    color: var(--text-color);
    z-index: 101;
    position: fixed;
    inset: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    gap: 1.5rem;
    /* an AdwStatusPage with a spinner for its icon */
    loading-indicator {
      width: 64px;
    }
    .loading-title {
      margin: 0;
      font-size: 1.75rem;
      font-weight: 800;
    }
    transition:
      opacity 1s ease-out,
      display 1s allow-discrete;
    &[hidden] {
      display: none;
      opacity: 0;
      pointer-events: none;
    }
    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  }
`;
