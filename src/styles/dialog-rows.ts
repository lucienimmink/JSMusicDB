import { css } from 'lit';
import { focusRingInside } from './focus-ring';

/* Rows of a boxed list that are links or buttons: activatable rows with a
   suffix icon, as the links and pages of AdwAboutDialog are. */
export default css`
  .boxed-list {
    list-style: none;
  }
  :is(a, button).row {
    width: 100%;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    text-decoration: none;
    cursor: pointer;
    &:hover {
      background-color: var(--hover-bg);
    }
    &:active {
      background-color: var(--active-bg);
    }
    &:focus-visible {
      ${focusRingInside}
    }
  }
  .row-icon {
    flex: 0 0 auto;
    display: grid;
    opacity: var(--dim-opacity);
    svg {
      width: 1rem;
      height: 1rem;
    }
    &.flip:dir(rtl) svg {
      scale: -1 1;
    }
  }
`;
