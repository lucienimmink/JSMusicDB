import { css } from 'lit';

/*
 * Media controls, styled after libadwaita: circular flat buttons, with the
 * play/pause button as a circular "suggested-action" (accent filled) button.
 */
export default css`
  .controls {
    display: flex;
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding-inline-end: 0.5rem;

    .btn {
      display: flex;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      width: 44px;
      aspect-ratio: 1/1;
      padding: 0;
      border-radius: 50%;
      color: var(--text-color);
      background-color: transparent;
      border: 0;
      transition:
        color 0.2s ease-in-out,
        background-color 0.2s ease-in-out,
        opacity 0.2s ease-in-out;
      position: relative;
      opacity: 1;
      svg {
        width: 24px;
      }
      & + .btn {
        margin: 0;
      }
      &:hover {
        background-color: var(--hover-bg);
        outline: none;
      }
      &:focus-visible {
        outline: 2px solid var(--focus-ring);
        outline-offset: 2px;
      }
      &:active {
        background-color: var(--active-bg);
      }
      &.active {
        background-color: var(--active-bg);
        color: var(--primary);
      }
      &.play {
        background-color: var(--primary);
        color: var(--letter-color);
        &:hover {
          background-color: color-mix(
            in srgb,
            var(--primary) 90%,
            var(--letter-color)
          );
        }
        &:active {
          background-color: color-mix(
            in srgb,
            var(--primary) 80%,
            var(--letter-color)
          );
        }
      }
    }
  }
  @media (min-width: 576px) {
    .controls {
      .btn {
        width: 58px;
        svg {
          width: 33px;
        }
      }
    }
  }
`;
