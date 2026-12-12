import { css } from 'lit';

export default css`
  app-link {
    display: flex;
    padding: 0 1rem;
    /* phones: a little smaller and closer to the edge, so more of a long
       name fits */
    @media (max-width: 575.98px) {
      padding-inline: 0.75rem;
      font-size: 0.9375rem;
    }
    height: 100%;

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
    flex: none;
    border: 1px solid var(--background2);
    border-radius: var(--radius-small);
  }
  .details {
    flex-grow: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    max-width: calc(100vw - 2rem - 50px - 0.75rem);
    @media (max-width: 575.98px) {
      max-width: calc(100vw - 1.5rem - 50px - 0.75rem);
    }
    .artist,
    .album {
      display: block;
      white-space: nowrap;
      text-overflow: ellipsis;
      overflow: hidden;
    }
  }
`;
