import { css } from 'lit';
import popoverMenu from './popover-menu';

/* The primary menu: a header bar button with open-menu-symbolic and a
   popover of app-wide items (popover-menu styles). */
export default [
  popoverMenu,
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
    /* The style switcher: three round buttons, as in GNOME Text Editor:
       the system style half light and half dark. The chosen one has a ring
       in the accent colour. */
    /* small swatches; the buttons stay big enough to tap */
    .style-switcher {
      display: flex;
      justify-content: center;
      gap: 4px;
      padding: 2px 6px;
    }
    .style-switcher [role='menuitemradio'] {
      display: grid;
      place-items: center;
      width: 36px;
      min-height: 32px;
      height: 32px;
      padding: 0;
      border-radius: 6px;
      background: transparent;
      &::before {
        content: '';
        width: 18px;
        height: 18px;
        border-radius: 50%;
        box-shadow: inset 0 0 0 1px var(--border-colour);
      }
      &.system::before {
        background: linear-gradient(135deg, #fff 50%, #222226 50%);
      }
      &.light::before {
        background: #fff;
      }
      &.dark::before {
        background: #222226;
      }
      &:hover {
        background: var(--hover-bg);
      }
      &[aria-checked='true']::before {
        box-shadow:
          inset 0 0 0 1px var(--border-colour),
          0 0 0 1.5px var(--background3),
          0 0 0 3px var(--primary);
      }
    }
  `,
];
