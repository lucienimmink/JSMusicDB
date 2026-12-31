import { css } from 'lit';
import { flatButton } from './flat-button';

/* A libadwaita header bar: a back button at the start of a pushed page; the
   view switcher in the centre on wide screens, or on phones the page's
   title (an AdwWindowTitle); search and the menus at the end.

   The last top bar casts the shade: this one, or the search bar or letter
   bar below it, which then sets --main-header-shadow to none. */
export default css`
  ::selection {
    background-color: var(--primary);
    color: var(--letter-color);
  }
  /* The centre is centred while it fits between equal start and end
     columns. The start and end never get narrower than their buttons, so
     a long title is cut short with an ellipsis instead of running under
     them, and the buttons keep their size. */
  .headerbar {
    display: grid;
    grid-template-columns:
      minmax(max-content, 1fr) minmax(0, max-content)
      minmax(max-content, 1fr);
    align-items: center;
    gap: 6px;
    box-sizing: border-box;
    height: var(--headerbar-height);
    margin: 0;
    /* room for the window controls of an installed app */
    padding-inline: 7px
      calc(
        7px +
          100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, 100vw)
      );
    /* solid, on every page and screen size */
    background: var(--headerbar-bg);
    box-shadow: var(--main-header-shadow, var(--headerbar-raised-shadow));
    color: var(--headerbar-color);
    transition: var(--colour-transition);
    font-size: 1rem;
    font-weight: 400;
    /* an installed app's title bar: drag the window by it */
    @media (display-mode: window-controls-overlay) {
      app-region: drag;
    }
  }
  /* another window is in use */
  @container style(--window-inactive: 1) {
    .headerbar {
      background: var(--headerbar-inactive-bg);
      > * {
        opacity: var(--headerbar-inactive-opacity);
      }
    }
  }
  .start,
  .end {
    display: flex;
    align-items: center;
    gap: 6px;
    > * {
      flex-shrink: 0;
    }
  }
  .end {
    justify-content: flex-end;
  }
  button,
  app-link {
    app-region: no-drag;
  }
  ${flatButton('button')}
  button {
    color: var(--headerbar-color);
  }
  svg {
    width: 20px;
  }
  .back svg {
    &:dir(rtl) {
      scale: -1 1;
    }
  }
  /* where a skin has the main menu: first in the bar, as a menu bar is, or
     before the search button instead of after it. On phones it is never
     beside the back button. */
  @media (min-width: 576px) {
    @container style(--menu-side: start) {
      .headerbar {
        position: relative;
      }
      .start {
        padding-inline-start: 42px;
      }
      main-menu {
        position: absolute;
        inset-inline-start: 7px;
      }
    }
    /* the back button before that menu, which makes room for it */
    @container style(--menu-side: start) and style(--back-side: before-menu) {
      .start:has(.back) {
        padding-inline-start: 0;
      }
      .back {
        margin-inline-end: 42px;
      }
      .start:has(.back) ~ .end main-menu {
        inset-inline-start: 49px;
      }
    }
  }
  /* or the back button where the page starts, beside the views */
  @media (min-width: 1024px) {
    @container style(--back-side: page) {
      .back {
        margin-inline-start: var(--nav-width, 0px);
      }
    }
  }
  @container style(--menu-side: before-search) {
    .search-toggle {
      order: 1;
    }
  }
  .centre {
    display: flex;
    justify-content: center;
    min-width: 0;
  }
  /* the switcher on wide screens, the title on phones, where the switcher
     is the bar at the bottom. The title stays the page's heading for
     screen readers. */
  @media (min-width: 576px) {
    .window-title {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
  }
  @media (max-width: 575.98px) {
    .centre view-switcher {
      display: none;
    }
  }
  .window-title {
    margin: 0;
    font-size: inherit;
    font-weight: inherit;
    display: flex;
    flex-direction: column;
    align-items: center;
    min-width: 0;
    line-height: 1.25;
    text-align: center;
    span {
      max-width: 100%;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
  }
  .title {
    font-size: var(--window-title-size);
    font-weight: var(--window-title-weight);
  }
  .subtitle {
    font-size: 0.8125rem;
    opacity: 0.7;
  }
  /* a link, in the colour of the text */
  .artist {
    --text-color: var(--headerbar-color);
    app-link:hover {
      text-decoration: underline;
    }
  }
  @media (min-width: 1024px) {
    /* the views are along the side of the window (view-switcher.ts): the bar
       has the page's title */
    @container style(--navigation: sidebar) or style(--navigation: rail) {
      .centre view-switcher {
        display: none;
      }
      .window-title {
        position: static;
        width: auto;
        height: auto;
        overflow: visible;
        clip-path: none;
      }
    }
  }
  /* the title at the start, after the back button, on phones; between that
     and the wide windows below the bar has the switcher */
  @media (max-width: 575.98px) {
    @container style(--window-title-align: start) {
      .headerbar {
        grid-template-columns: max-content minmax(0, 1fr) max-content;
      }
      .centre {
        justify-content: start;
        padding-inline-start: 6px;
      }
      .window-title {
        align-items: start;
        text-align: start;
      }
    }
  }
  /* there it starts where the page does, beside the views */
  @media (min-width: 1024px) {
    @container (style(--window-title-align: start) or style(--window-title-align: start-wide)) and (style(--navigation: sidebar) or style(--navigation: rail)) {
      .headerbar {
        grid-template-columns: max-content minmax(0, 1fr) max-content;
      }
      .start {
        box-sizing: border-box;
        min-width: calc(var(--nav-width, 0px) - 7px);
      }
      .centre {
        justify-content: start;
        padding-inline-start: 6px;
      }
      .window-title {
        align-items: start;
        text-align: start;
      }
    }
  }
  @container style(--window-subtitle: beside) {
    .window-title {
      flex-direction: row;
      align-items: baseline;
      gap: 0.5rem;
    }
    /* the title is the last to be cut short */
    .subtitle {
      flex-shrink: 9999;
    }
  }
  /* only of an album, whose page has it too */
  @container style(--window-subtitle: none) {
    .artist {
      display: none;
    }
  }
`;
