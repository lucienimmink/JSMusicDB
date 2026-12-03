import { css } from 'lit';

export default css`
  :host {
    --distance: 3vw;
    display: block;
    flex-direction: row;
    flex-wrap: wrap;
    justify-content: center;
    align-content: flex-start;
    align-items: stretch;
    display: flex;
    padding: var(--distance) 0;
    gap: var(--distance);
  }
  app-link {
    album-art {
      display: block;
      transition: transform 0.2s ease-in-out;
    }
    &:hover album-art {
      transform: scale(1.05);
    }
    &:active album-art {
      transform: scale(0.95);
    }
    .panel {
      overflow: hidden;
      transition: all 0.2s ease-in-out;
    }
    &:focus-within .panel {
      outline: 2px solid var(--focus-ring);
      outline-offset: 2px;
    }
  }
  @media (min-width: 768px) {
    :host {
      --distance: 1vw;
      margin-left: var(--distance);
      width: calc(100% - 2 * var(--distance));
    }
  }
`;
