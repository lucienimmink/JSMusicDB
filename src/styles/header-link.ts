import { css } from 'lit';

/* A heading with a link to more at its end, as a plugin's home panel has. Markup:
   h2.header.with-link > a.header-link. */
export default css`
  .header.with-link {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
  }
  .header-link {
    font-size: 0.875rem;
    font-weight: var(--strong-weight);
    color: var(--primary);
    text-decoration: none;
    border-radius: var(--radius-button);
    transition: var(--colour-transition);
    &:hover {
      text-decoration: underline;
    }
    &:focus-visible {
      outline: 2px solid var(--focus-ring);
      outline-offset: 2px;
    }
    @media (forced-colors: active) {
      color: LinkText;
    }
  }
`;
