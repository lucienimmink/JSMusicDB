import { css } from 'lit';

/* A list of tracks as a libadwaita boxed list: a card of track rows, each
   with its own hairline. The last row's hairline is tucked under the card's
   edge. Put the rows (or the virtualizer that lays them out) straight in it. */
export default css`
  .track-list {
    display: block;
    box-sizing: border-box;
    overflow: hidden;
    margin-inline: 0.75rem;
    border-radius: var(--radius-large);
    background: var(--background3);
    box-shadow: var(--card-shadow);
    transition: var(--colour-transition);
    > :last-child {
      margin-block-end: -1px;
    }
    track-in-list {
      display: block;
      width: 100%;
      cursor: pointer;
    }
    @media (min-width: 768px) {
      margin-inline: 0;
    }
  }
`;
