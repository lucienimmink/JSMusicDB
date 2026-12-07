import { css } from 'lit';

export default css`
  .container {
    display: block;
    @media (min-width: 1024px) {
      padding-top: 257px;
    }
  }
  .album-details {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  track-in-list {
    cursor: pointer;
    display: block;
    position: relative;
    z-index: 1;
    &:hover {
      background-color: var(--hover-bg);
    }
  }
  .header {
    z-index: 2;
  }

  @media (min-width: 1024px) {
    album-details {
      position: fixed;
      width: 100vw;
      z-index: 3;
    }
  }
`;
