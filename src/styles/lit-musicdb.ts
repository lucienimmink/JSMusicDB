import { css } from 'lit';

export default css`
  /* --app-top is the height of the fixed bars above the page: the header
     bar (or the search bar over it), and on wide screens the letter bar
     while that setting is on. Pages offset their sticky headers by it.
     --app-bottom is the height of the fixed bars below it: the player while
     something plays, and on phones the view switcher bar. */
  main {
    /* the fixed bars, and the connection banner under them while shown */
    --top-bars: var(--headerbar-height);
    --banner-height: 0px;
    --app-top: calc(var(--top-bars) + var(--banner-height));
    --player-height: 0px;
    --player-gap: calc(16px * var(--frosted-glass));
    /* the player's card: its album art, and 1px borders above and, while it
       floats, below. It floats as frosted glass; with a skin without that it
       is a bar along the bottom, over the window's width: --docked is 1. */
    --docked: calc(1 - var(--frosted-glass));
    --player-art: 75px;
    --player-card: calc(var(--player-art) + 1px + 1px * var(--frosted-glass));
    --switcher-height: 0px;
    /* what a skin with the views along the side takes there */
    --nav-width: 0px;
    --app-bottom: calc(var(--player-height) + var(--switcher-height));
    touch-action: pan-y pinch-zoom;
    /* the page makes way for the banner as it slides in, and comes back up
       with it: a registered length (base.css) */
    transition: --banner-height var(--motion) var(--edge-easing);
    &:has(> connection-banner[lost]) {
      --banner-height: 3rem;
    }
    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
    /* the controls on Now playing float in every skin: a toast stays above
       them */
    &:has(now-playing) {
      --toast-lift: calc(32px * var(--docked));
    }
    /* slim: what another device plays, while nothing plays here */
    &:has(> follow-bar) {
      --player-card: 3.5rem;
    }
    &:has(> :is(lit-player, lit-follow-player, follow-bar)) {
      /* the player, while it floats with its gap below and above it */
      --player-height: calc(var(--player-card) + 2 * var(--player-gap));
    }
    @media (min-width: 768px) {
      --player-art: 96px;
    }
    @media (max-width: 575.98px) {
      /* above the view switcher bar, and clear of a phone's narrow edges */
      --player-gap: calc(8px * var(--frosted-glass));
      /* 4px + 48px tab + 4px, the hairline, and the phone's home bar */
      --switcher-height: calc(57px + env(safe-area-inset-bottom, 0px));
      /* Now playing goes over the bar too, as the player grown to a sheet;
         with nothing playing it is a page as the others. By the attribute,
         which changes within the page's transition: the bar slides away */
      :host([playing]) &:has(> :is(lit-player, lit-follow-player)) {
        --switcher-height: 0px;
        > view-switcher[bar] {
          display: none;
        }
      }
    }
    @media (min-width: 1024px) {
      &:not(.no-letter-nav) {
        --top-bars: calc(2 * var(--headerbar-height));
      }
    }
  }
  main-header {
    height: var(--headerbar-height);
    margin: 0;
    padding: 0;
    position: fixed;
    left: env(titlebar-area-x, 0px);
    right: 0;
    top: env(titlebar-area-y, 0);
    z-index: 4;
  }
  /* The lowest top bar casts the shade: the header bar (or the search bar
     over it), or the letter bar under it. */
  @media (min-width: 1024px) {
    main:not(.no-letter-nav) > main-header,
    main:not(.no-letter-nav) > search-bar {
      --main-header-shadow: none;
      --search-bar-shadow: none;
    }
  }
  /* The search bar slides down over the header bar, in its place: the
     window's title bar area, clear of an installed app's window controls */
  search-bar {
    position: fixed;
    left: env(titlebar-area-x, 0px);
    top: env(titlebar-area-y, 0px);
    width: env(titlebar-area-width, 100%);
    z-index: 5;
    translate: 0 -100%;
    /* hidden once it has slid away; visible at once when it opens, so its
       entry can take the focus */
    visibility: hidden;
    transition:
      translate var(--motion) var(--edge-easing),
      visibility 0s var(--motion);
    &[open] {
      translate: 0 0;
      visibility: visible;
      transition: translate var(--motion) var(--edge-easing);
    }
    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  }
  letter-nav {
    position: fixed;
    inset-inline: 0;
    top: var(--headerbar-height);
    z-index: 2;
    display: none;
    @media (min-width: 1024px) {
      display: block;
    }
  }
  /* AdwBanner: under the top bars, which it moves the page below */
  connection-banner {
    position: fixed;
    inset-inline: 0;
    top: calc(env(titlebar-area-y, 0px) + var(--top-bars));
    z-index: 3;
    /* it slides out from under the bars, and back: only then it is gone */
    translate: 0 -100%;
    transition:
      translate var(--motion) var(--edge-easing),
      display var(--motion) allow-discrete;
    &[lost] {
      translate: 0 0;
      @starting-style {
        translate: 0 -100%;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  }
  #outlet {
    display: block;
    margin-top: var(--app-top);
    margin-inline-start: var(--nav-width);
    padding-bottom: calc(var(--app-bottom) + 50px);
    min-height: calc(100dvh - var(--app-top) - var(--app-bottom) - 50px);
  }
  /* The column browser fills the window below the top bars, so its columns
     and playlist scroll on their own; a floating player is over the playlist,
     which leaves room at its end, and a docked one below it. It needs a wide window: below that, it
     only says so. */
  @media (min-width: 1024px) {
    #outlet.browse {
      --browse-height: calc(
        100dvh - var(--app-top) - var(--app-bottom) * var(--docked)
      );
      height: var(--browse-height);
      min-height: 0;
      padding-bottom: 0;
      box-sizing: border-box;
    }
  }
  /* AdwViewSwitcherBar, on phones only: at the bottom of every page but Now
     playing */
  view-switcher[bar] {
    position: fixed;
    inset-inline: 0;
    bottom: 0;
    z-index: 3;
    /* as high as the page counts on: a hairline is thinner than 1px on a
       screen that has, say, 2.625 pixels for each */
    box-sizing: border-box;
    height: var(--switcher-height);
    @media (min-width: 576px) {
      display: none;
    }
  }
  /* or along the side of a wide window, as a skin has it: --navigation */
  @media (min-width: 1024px) {
    @container style(--navigation: sidebar) {
      main:not(.playing) {
        --nav-width: 13.5rem;
      }
    }
    @container style(--navigation: rail) {
      main:not(.playing) {
        --nav-width: 6rem;
      }
    }
    @container style(--navigation: sidebar) or style(--navigation: rail) {
      main:not(.playing) view-switcher[bar] {
        display: block;
        inset: var(--app-top) auto calc(var(--app-bottom) * var(--docked)) 0;
        inset-inline: 0 auto;
        height: auto;
        box-sizing: border-box;
        width: var(--nav-width);
      }
    }
  }
  /* The player floats over the page, a card clear of the window's edges
     and of the view switcher bar on phones, at most as wide as the page's
     content. Docked, it is a bar from edge to edge, that goes on for 1px
     under the bar below it: nothing shows through between the two. */
  :is(lit-player, lit-follow-player, follow-bar) {
    position: fixed;
    inset-inline: calc(
        var(--nav-width) * var(--frosted-glass) + var(--player-gap)
      )
      var(--player-gap);
    bottom: calc(
      var(--switcher-height) + var(--player-gap) - 1px * var(--docked)
    );
    max-width: calc(75rem + 1000rem * var(--docked));
    margin-inline: auto;
    height: calc(var(--player-card) + 1px * var(--docked));
    box-sizing: border-box;
    border-radius: calc(var(--radius-large) * var(--frosted-glass));
    z-index: 2;
    /* it rises from the bottom when the music starts */
    transition:
      translate var(--motion) var(--slide-easing),
      var(--colour-transition);
    @starting-style {
      translate: 0 calc(100% + var(--player-gap) + var(--switcher-height));
    }
    @media (prefers-reduced-motion: reduce) {
      transition: var(--colour-transition);
    }
  }
  /* Files dragged over the window: a card that says what dropping does,
     over the app, behind frosted glass as behind a modal dialog
     (dialog-backdrop.ts). The overlay takes the drag, so the page under it
     (an iframe of a plugin, too) never sees it; its card does not, so the
     drag never leaves the overlay for a child of it. */
  .drop-overlay {
    position: fixed;
    inset: 0;
    z-index: 100;
    display: grid;
    place-items: center;
    padding: 1.5rem;
    background: var(--dialog-backdrop-background);
    backdrop-filter: var(--dialog-backdrop-filter);
    animation: drop-backdrop-in var(--motion) var(--fade-easing);
    * {
      pointer-events: none;
    }
    @media (prefers-reduced-motion: reduce) {
      &,
      .drop-target {
        animation: none;
      }
    }
  }
  .drop-target {
    animation: drop-target-in var(--motion) var(--open-easing);
    display: grid;
    justify-items: center;
    gap: 0.75rem;
    box-sizing: border-box;
    width: min(100%, 28rem);
    padding: 3rem 1.5rem;
    border: var(--drop-border);
    border-radius: var(--drop-radius);
    background: linear-gradient(var(--drop-tint) 0 0), var(--background3);
    color: var(--text-color);
    box-shadow: var(--dialog-shadow);
    transition: var(--colour-transition);
    svg {
      width: 64px;
      height: 64px;
      opacity: var(--dim-opacity);
    }
    p {
      margin: 0;
      font-size: 1.5rem;
      font-weight: var(--title-weight);
    }
  }
  @keyframes drop-backdrop-in {
    from {
      opacity: 0;
    }
  }
  @keyframes drop-target-in {
    from {
      opacity: 0;
      scale: var(--dialog-scale);
    }
  }
`;
