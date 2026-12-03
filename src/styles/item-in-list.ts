import { css } from 'lit';

export default css`
  app-link {
    display: flex;
    padding: 0 1rem;
    height: 100%;
    transition: background-color 0.2s ease-in-out;

    &:hover {
      background: var(--hover-bg);
    }
    &:active {
      background: var(--active-bg);
    }
  }
  album-art {
    width: 50px;
    height: 50px;
    margin-right: 0.75rem;
    flex-grow: 0;
    flex-shrink: 0;
    border: 1px solid var(--background2);
    border-radius: var(--radius-small);
  }
  .details {
    flex-grow: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    max-width: calc(100vw - 2rem - 50px - 0.75rem);
    .artist,
    .album {
      display: block;
      white-space: nowrap;
      text-overflow: ellipsis;
      overflow: hidden;
    }
  }
`;
