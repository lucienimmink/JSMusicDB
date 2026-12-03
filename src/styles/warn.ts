import { css } from 'lit';

export default css`
  .warn {
    margin-top: 130px;
    color: var(--text-color);
    background-color: var(--primary-subtle);
    border-radius: var(--radius-large);
    position: relative;
    padding: 0.75rem 1.25rem;
    margin-bottom: 1rem;
    transition:
      background-color 0.5s ease-in-out,
      color 0.5s ease-in-out;
  }
`;
