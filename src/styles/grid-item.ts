import { css } from 'lit';

export default css`
  app-link {
    album-art {
      display: block;
      transition: transform 0.2s ease-in-out;
      @media (prefers-reduced-motion: reduce) {
        transition: none;
      }
    }
    &:hover album-art {
      transform: scale(1.05);
    }
    &:active album-art {
      transform: scale(0.95);
    }
    .panel {
      overflow: hidden;
    }
    &:focus-within .panel {
      outline: 2px solid var(--focus-ring);
      outline-offset: 2px;
    }
  }
`;
