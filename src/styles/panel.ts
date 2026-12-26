import { css } from 'lit';

export default css`
  .panel {
    width: 44vw;
    height: 44vw;
    cursor: pointer;
    background-size: contain;
    position: relative;
    border: 0;
    border-radius: var(--radius-large);
    box-shadow: var(--card-shadow);
    box-sizing: border-box;
    /* the label covers the bottom: the placeholder sits above it */
    &:has(> .panel-info) {
      --default-art-shift: -20px;
    }

    @media (min-width: 576px) {
      width: 19vw;
      height: 19vw;
    }
    @media (min-width: 768px) {
      width: 15vw;
      height: 15vw;
    }
    @media (min-width: 1024px) {
      width: 14vw;
      height: 14vw;
      max-width: 300px;
      max-height: 300px;
    }
  }
  /* On the home page a tile fills its column of the grid (see home.ts) */
  .panel-home {
    width: 100%;
    height: auto;
    max-width: none;
    max-height: none;
    aspect-ratio: 1;
  }
  .panel-info {
    position: absolute;
    inset: auto 0 0;
    padding: var(--radius-medium);
    margin: var(--radius-small);
    border-radius: var(--radius-medium);
    text-align: start;
    pointer-events: none;
    > span {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-weight: var(--strong-weight);
      line-height: 1.3;
    }
    > span.small {
      font-size: 0.82rem;
      font-weight: 400;
      font-feature-settings: 'tnum';
      opacity: 0.8;
    }
  }
`;
