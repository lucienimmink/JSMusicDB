import { css } from 'lit';

/*
 * The art of a paused track, an <album-art class="paused">: darker, with a
 * pause symbol in the middle, in the on-screen-display colours. It is part of
 * the art itself, and the same share of it at any size, so it grows along where
 * the player's art grows into Now playing's.
 */
export default css`
  album-art {
    position: relative;
    &::after {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: inherit;
      background: rgb(0 0 6 / 50%)
        url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%23fff'%3E%3Crect x='5' y='3' width='5' height='18' rx='1.5'/%3E%3Crect x='14' y='3' width='5' height='18' rx='1.5'/%3E%3C/svg%3E")
        center / 32% auto no-repeat;
      pointer-events: none;
      opacity: 0;
      transition: opacity var(--motion) linear;
    }
    &.paused::after {
      opacity: 1;
    }
  }
`;
