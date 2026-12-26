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
  /* A disc's heading sits above its card of tracks, clear of it so the
     card's top edge shows. Two pixels, not one: a disc further down can land
     on a fraction of a pixel, and then the heading covers a one-pixel gap */
  .header {
    z-index: 2;
    padding-bottom: 0.5rem;
    margin-bottom: 2px;
  }
  album-details {
    @media (min-width: 1024px) {
      position: fixed;
      width: calc(100vw - var(--nav-width, 0px));
      z-index: 3;
    }
  }
`;
