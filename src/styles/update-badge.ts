import { css } from 'lit';

/** Dot that marks an icon while an app update is waiting. */
export default css`
  .update-badge {
    position: absolute;
    top: -2px;
    right: -4px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--primary);
    box-shadow: var(--card-shadow);
    pointer-events: none;
    transition: var(--colour-transition);
  }
`;
