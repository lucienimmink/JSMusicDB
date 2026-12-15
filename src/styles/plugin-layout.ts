import { css } from 'lit';

/* How plugin content lines up with the app's own pages, as host.styles.layout.
   - .section: a block of content under an h2.header, such as a boxed list,
     inset like the app's cards (at the edge of the container on wide
     screens, 0.75rem in on narrow ones, where the page has no padding) with
     room before the next heading. Its children get a little space between.
   - links in the accent colour, as the home page's "Listening history"; a
     link that is a row's title stays in the text colour.
   - <album-art> at the start of a .row: small and rounded, as in the home
     page's "Recently played".
   A page puts its sections in a .container.container-block. */
export default css`
  .section {
    margin: 0.75rem 0.75rem 2rem;
    @media (min-width: 768px) {
      margin-inline: 0;
    }
    > * {
      margin-block: 0;
    }
    > * + * {
      margin-block-start: 0.75rem;
    }
  }

  a {
    color: var(--primary);
    text-decoration: none;
    border-radius: var(--radius-small);
    transition: var(--colour-transition);
    &:hover {
      text-decoration: underline;
    }
    &:focus-visible {
      outline: 2px solid var(--focus-ring);
      outline-offset: 2px;
    }
  }
  a.row-title {
    color: inherit;
  }

  .row > album-art {
    flex: 0 0 auto;
    width: 48px;
    height: 48px;
    border-radius: var(--radius-small);
    overflow: hidden;
  }
`;
