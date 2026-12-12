import { css } from 'lit';

export default css`
  button {
    font-family: inherit;
    cursor: pointer;
    background: none;
    border: 0;
    padding: 0;
  }
  ul {
    list-style: none;
    position: fixed;
    top: var(--app-top, 100px);
    left: 0;
    width: 74px;
    color: var(--text-color);
    /* a libadwaita sidebar, with its shade against the content */
    background: var(--sidebar-bg);
    transition: var(--colour-transition);
    overflow-x: hidden;
    overflow-y: auto;
    touch-action: pan-y pinch-zoom;
    margin: 0;
    padding: 0.5rem 0 0;
    height: calc(100vh - var(--app-top, 100px));
    border-right: 1px solid var(--sidebar-shade);
    li.title {
      position: sticky;
      background: var(--sidebar-bg-seethrough);
      top: 0;
      app-region: no-drag;
    }
    li span {
      display: none;
    }
  }
  .player ul {
    height: calc(100vh - var(--app-top, 100px) - 80px);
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
    --menu-content-justify: center;
    display: block;
    color: var(--text-color);
    margin: 2px 6px;
    border-radius: var(--radius-small);
    position: relative;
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
  }
  svg {
    width: 20px;
  }
  ul li span.icon {
    display: inline-flex;
    position: relative;
    margin: 0;
  }
  .active app-link {
    font-weight: 700;
    background-color: var(--button-bg);
    &:hover {
      background-color: var(--button-hover-bg);
    }
  }
  .full {
    touch-action: pan-y pinch-zoom;
    backdrop-filter: blur(5px) grayscale(1);
    inset: 0;
    opacity: 0;
    pointer-events: none;
    position: fixed;
    transition: opacity 0.2s ease-in-out;
    z-index: 100;
    &.open {
      opacity: 1;
      pointer-events: auto;
    }
    &.dragging {
      opacity: var(--menu-progress);
      pointer-events: auto;
      transition: none;
    }
    &::before {
      content: '';
      display: block;
      position: absolute;
      inset: 0;
      background: rgba(0, 0, 0, 0.4);
    }
  }
  .slide-menu {
    position: fixed;
    inset: 0;
    max-width: 300px;
    background: var(--sidebar-bg);
    transition: transform 0.2s ease-in-out;
    z-index: 101;
    transform: translateX(calc(-100% - 1px));
    view-transition-name: full-side-nav-list;
    &.open {
      transform: translateX(0);
    }
    &.dragging {
      transform: translateX(calc((1 - var(--menu-progress)) * (-100% - 1px)));
      transition: none;
    }
    app-link {
      --menu-content-justify: flex-start;
      @media (min-width: 576px) {
        padding-inline-start: 25px;
      }
    }
    ul {
      top: 0;
      height: 100%;
      width: 100%;
    }
    li span {
      display: inline-block;
      margin-left: 0.75rem;
    }
  }
  h1 {
    margin: 0 0 0 1rem;
    display: flex;
    font-weight: 700;
    height: 50px;
    align-items: center;
    color: var(--text-color);
    div {
      height: 100%;
      padding-top: 0;
      flex-grow: 1;
    }
    a,
    button {
      text-decoration: none;
      color: var(--text-color);
      margin-right: 1rem;
      display: flex;
      align-items: center;
    }
    svg {
      width: 25px;
      fill: currentColor;
    }
    button {
      width: 36px;
      height: 36px;
      border-radius: var(--radius-small);
      justify-content: center;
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
    @media (min-width: 576px) {
      padding-inline: 10px;
      button {
        margin-right: 0;
      }
    }
  }
  input[type='search'] {
    width: calc(100% - 2rem);
    margin: 8px 1rem;
  }
`;
