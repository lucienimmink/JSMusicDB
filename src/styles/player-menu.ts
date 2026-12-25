import { css } from 'lit';
import mainMenu from './main-menu';

/* A menu in the player or on Now playing: a round button, sized by the
   player (--menu-button-size, --menu-button-icon), and a popover in plain
   text, without the shadow the text over the art has. */
export default [
  mainMenu,
  css`
    .menu-button {
      width: var(--menu-button-size, 36px);
      height: var(--menu-button-size, 36px);
      border-radius: 50%;
      svg {
        width: var(--menu-button-icon, 20px);
      }
    }
    [popover] {
      text-shadow: none;
    }
  `,
];
