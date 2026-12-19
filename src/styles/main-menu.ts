import { css } from 'lit';
import popoverMenu from './popover-menu';
import toggleGroup from './toggle-group';

/* The primary menu: a header bar button with open-menu-symbolic and a
   popover of app-wide items (popover-menu styles). */
export default [
  popoverMenu,
  toggleGroup,
  css`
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
      &:has(+ :popover-open) {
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
    /* the style switcher: icons instead of words */
    .toggle-group > [role='menuitemradio'] {
      justify-content: center;
      min-height: 34px;
      padding: 0;
      svg {
        width: 18px;
        height: 18px;
      }
    }
  `,
];
