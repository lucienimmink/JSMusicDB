import { css } from 'lit';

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
    height: 50px;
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
    color: var(--text-color);
    transition: var(--colour-transition);
    font-size: 1rem;
    font-weight: 400;
    /* an installed app's title bar: drag the window by it */
    @media (display-mode: window-controls-overlay) {
      app-region: drag;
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
  button {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-small);
    background: none;
    color: var(--text-color);
    font-family: inherit;
    cursor: pointer;
    &:hover {
      background: var(--hover-bg);
    }
    &:active,
    &.pressed {
      background: var(--active-bg);
    }
    &:focus-visible {
      outline: 2px solid var(--focus-ring);
      outline-offset: 2px;
    }
  }
  svg {
    width: 20px;
  }
  .back svg {
    &:dir(rtl) {
      scale: -1 1;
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
    view-transition-name: main-header-text;
    span {
      max-width: 100%;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
  }
  .title {
    font-weight: 700;
  }
  .subtitle {
    font-size: 0.8125rem;
    opacity: 0.7;
  }
`;
