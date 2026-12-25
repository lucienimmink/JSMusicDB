import { css } from 'lit';

/* AdwStatusPage: a large dimmed icon (or a spinner while something loads),
   a title and a description, in the middle of the page. Markup:
   .status-page > .status-icon, h3.status-title, p.status-description. */
export default css`
  .status-page {
    display: grid;
    justify-items: center;
    align-content: center;
    gap: 0.75rem;
    min-height: calc(100dvh - var(--app-top, var(--headerbar-height)) - 14rem);
    padding: 2rem 0.75rem;
    text-align: center;
  }
  .status-icon {
    display: grid;
    place-items: center;
    width: 128px;
    height: 128px;
    margin-bottom: 1.5rem;
    opacity: var(--dim-opacity);
    svg {
      width: 100%;
      height: 100%;
      margin: 0;
    }
    loading-indicator {
      width: 64px;
    }
  }
  .status-title {
    margin: 0;
    font-size: 1.75rem;
    font-weight: var(--title-weight);
  }
  .status-description {
    margin: 0;
    max-width: 30rem;
    font-variant-numeric: tabular-nums;
  }
`;
