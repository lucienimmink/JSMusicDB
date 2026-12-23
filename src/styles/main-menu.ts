import { css } from 'lit';
import { flatButton } from './flat-button';
import popoverMenu from './popover-menu';
import toggleGroup from './toggle-group';

/* The primary menu: a header bar button with open-menu-symbolic and a
   popover of app-wide items (popover-menu styles). */
export default [
  popoverMenu,
  toggleGroup,
  flatButton('.menu-button'),
  css`
    :host {
      display: inline-flex;
      app-region: no-drag;
    }
    .menu-button {
      color: var(--text-color);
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
