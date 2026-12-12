import { css } from 'lit';

/* The primary menu: a header bar button with open-menu-symbolic and a
   popover of app-wide items. The popover sits in the top layer, so it is
   placed by the component, below the button and lined up with its end. */
export default css`
  :host {
    display: inline-flex;
    app-region: no-drag;
  }
  .menu-button {
    position: relative;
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
    &.open {
      background: var(--active-bg);
    }
    &:focus-visible {
      outline: 2px solid var(--focus-ring);
      outline-offset: 2px;
    }
    svg {
      width: 20px;
    }
    .update-badge {
      top: 6px;
      right: 5px;
    }
  }
  [popover] {
    position: fixed;
    inset: auto;
    margin: 0;
    min-width: 12rem;
    padding: 6px;
    border: 0;
    border-radius: var(--radius-medium);
    background: var(--background3);
    color: var(--text-color);
    box-shadow: var(--dialog-shadow);
    transition: var(--colour-transition);
    &:focus {
      outline: none;
    }
  }
  [role='menuitem'] {
    position: relative;
    display: flex;
    align-items: center;
    width: 100%;
    min-height: 34px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--radius-small);
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
    &:hover {
      background: var(--hover-bg);
    }
    &:active {
      background: var(--active-bg);
    }
    &:focus-visible {
      outline: 2px solid var(--focus-ring);
      outline-offset: -2px;
    }
    .update-badge {
      position: static;
      margin-inline-start: auto;
    }
  }
`;
