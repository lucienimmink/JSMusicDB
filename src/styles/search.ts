import { css } from 'lit';

/* The results as cards of rows, like the lists they come from: artists and
   albums as on their own pages (item-in-list.ts), tracks as in a playlist
   (track-nav.ts), so a skin lays them out the same here. */
export default css`
  .container {
    display: block;
  }
  section {
    padding-block-end: 1.5rem;
  }
  /* clear of the card, so that its top edge shows: see album.ts */
  .header {
    z-index: 2;
    margin-block: 0 2px;
    padding-block-end: 0.5rem;
  }
  ol {
    margin-block: 0;
    padding: 0;
    list-style: none;
  }
  li {
    box-sizing: border-box;
    height: 70px;
    border-bottom: 1px solid var(--border-colour);
    /* a long name is cut off at the end of its row */
    container-type: inline-size;
  }
  .details {
    max-width: calc(100cqi - 2rem - 50px - 0.75rem);
    @media (max-width: 575.98px) {
      max-width: calc(100cqi - 1.5rem - 50px - 0.75rem);
    }
  }
`;
