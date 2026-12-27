import { css } from 'lit';
import pluginIcon from './plugin-icon';
import { focusRing } from './focus-ring';

export default css`
  /* a plugin's buttons among the page's own */
  plugin-overlay-buttons {
    display: contents;
  }
  ${pluginIcon}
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
      border-radius: var(--player-button-radius);
      color: var(--text-color);
      background-color: transparent;
      border: 0;
      transition: opacity var(--motion-fast) var(--fade-easing);
      position: relative;
      opacity: 1;
      svg {
        width: 24px;
      }
      @media (min-width: 576px) {
        width: 58px;
        svg {
          width: 33px;
        }
      }
      & + .btn {
        margin: 0;
      }
      &:hover {
        background-color: var(--hover-bg);
        outline: none;
      }
      &:focus-visible {
        ${focusRing}
      }
      &:active {
        background-color: var(--active-bg);
      }
      &.active {
        background-color: var(--active-bg);
        color: var(--primary);
      }
      &.play {
        border-radius: var(--play-button-radius);
        background-color: var(--play-button-bg);
        color: var(--play-button-color);
        box-shadow: var(--play-button-shadow);
        &:hover {
          background-color: var(--play-button-hover-bg);
        }
        &:active {
          background-color: var(--play-button-active-bg);
        }
      }
    }
  }
`;
