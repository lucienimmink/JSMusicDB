import { css } from 'lit';

/* A libadwaita header bar for the page: the sidebar button at the start, the
   page's title (an AdwWindowTitle) in the centre and the main menu at the
   end. While the sidebar is docked beside the page, it has the app's name
   and the main menu, so this bar drops both buttons.

   The last top bar casts the shade: this one, or the letter bar below it,
   which then sets --main-header-shadow to none. */
export default css`
  ::selection {
    background-color: var(--primary);
    color: var(--letter-color);
  }
  h1 {
    display: grid;
    grid-template-columns: 1fr minmax(0, max-content) 1fr;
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
    background: var(--headerbar-bg-seethrough);
    box-shadow: var(--main-header-shadow, var(--headerbar-raised-shadow));
    color: var(--text-color);
    transition: var(--colour-transition);
    font-size: 1rem;
    font-weight: 400;
    @media (min-width: 576px) {
      background: var(--headerbar-bg);
    }
    /* now playing is full-bleed: the header floats over it */
    &.playing {
      background: var(--headerbar-bg-seethrough);
      box-shadow: none;
    }
    &.customWindowControls {
      app-region: drag;
    }
  }
  .start,
  .end {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .end {
    justify-content: flex-end;
  }
  button,
  app-link,
  progress-bar {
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
    &:active {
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
  /* the sidebar is docked: its header bar has the app's name and menu */
  @media (min-width: 1024px) {
    h1:not(.playing) {
      .sidebar-toggle,
      .collapsed-only {
        display: none;
      }
    }
  }
  .window-title {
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
  progress-spinner {
    display: inline-block;
    font-size: 0.875rem;
  }
`;
