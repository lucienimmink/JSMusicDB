import { css } from 'lit';

export default css`
  .container {
    display: block;
    @media (min-width: 1024px) {
      padding-top: 255px;
    }
  }
  .album-details {
    margin: 0;
    padding: 0 0 1.5rem;
    list-style: none;
  }
  .album-details:first-child {
    padding-block-start: 1.5rem;
  }
  .track-list {
    position: relative;
    z-index: 1;
  }
  /* A disc's heading sits above its card of tracks */
  .header {
    z-index: 2;
    padding-bottom: 0.5rem;
  }
  album-details {
    @media (min-width: 1024px) {
      position: fixed;
      width: 100vw;
      z-index: 3;
    }
  }
`;
