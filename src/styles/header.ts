import { css } from 'lit';

export default css`
  ::selection {
    background-color: var(--primary);
    color: var(--letter-color);
  }
  a {
    color: var(--primary);
    text-decoration: none;
    flex-grow: 0;
    margin-right: 1rem;
    display: flex;
    align-items: center;
  }
  button {
    color: var(--text-color);
    font-family: inherit;
    cursor: pointer;
    background: none;
    border: 0;
    padding: 0;
    border-radius: var(--radius-small);
    justify-content: center;
    width: 36px;
    height: 36px;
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
    width: 25px;
    fill: currentColor;
  }
  .menu-toggle {
    position: relative;
    .update-badge {
      top: 4px;
      right: 2px;
    }
  }
  /* A libadwaita header bar. The last top bar casts the shade: this one, or
     the letter bar below it, which then sets --main-header-shadow to none. */
  h1 {
    background: var(--headerbar-bg-seethrough);
    box-shadow: var(--main-header-shadow, var(--headerbar-raised-shadow));
    color: var(--text-color);
    transition: var(--colour-transition);
    margin: 0;
    padding: 0 0 0 1rem;
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow: hidden;
    display: flex;
    align-items: center;
    height: 50px;
    font-weight: 700;
    div {
      height: 100%;
      padding: 0 1rem;
      line-height: 1.4;
    }
    &.customWindowControls div {
      max-width: calc(env(titlebar-area-width, 100%) - 60px);
      app-region: drag;
    }
    .album {
      display: inline-block;
    }
    @media (min-width: 576px) {
      background: var(--headerbar-bg);
    }
    /* now playing is full-bleed: the header floats over it */
    &.playing {
      background: var(--headerbar-bg-seethrough);
      box-shadow: none;
    }
  }
  app-link {
    color: var(--primary);
    app-region: no-drag;
  }
  div {
    flex-grow: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    view-transition-name: main-header-text;
  }
  progress-spinner {
    display: inline-block;
    flex-grow: 0;
    margin: 25px -14px 0 0;
    font-size: 0.875rem;
  }
  .md-up {
    @media (min-width: 576px) {
      display: inline;
    }
  }
`;
