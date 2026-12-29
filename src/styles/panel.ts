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
    text-align: var(--tile-align);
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
  /* A skin can have the names below the art, as the music players of most
     systems do: the art is the card then, and the names stand on the page. */
  @container style(--tile-text: below) {
    .panel:has(> .panel-info) {
      --default-art-shift: 0;
      height: auto;
      max-height: none;
      aspect-ratio: auto;
      overflow: visible;
      box-shadow: none;
      > album-art {
        aspect-ratio: 1;
        overflow: hidden;
        border-radius: var(--radius-large);
        box-shadow: var(--card-shadow);
      }
      > .panel-info {
        position: static;
        margin: 0;
        padding: 0.5rem 0.25rem 0.25rem;
        border-radius: 0;
        background: none;
        backdrop-filter: none;
        box-shadow: none;
        text-shadow: none;
        /* without a second line, such as a year: as high as the others, so
           that the art stays in line with theirs */
        &:not(:has(> .small))::after {
          content: '\\a0';
          display: block;
          font-size: 0.82rem;
          line-height: 1.3;
        }
      }
    }
  }
`;
