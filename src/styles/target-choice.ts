import { css } from 'lit';
import { switchStyles } from './switch';

/** The places to play in a menu (play-on-menu.ts), for the menu around them. */
export const targetChoiceStyles = css`
  ${switchStyles}
  .wide,
  .narrow {
    display: contents;
  }
  @media (max-width: 767.98px) {
    .wide {
      display: none;
    }
  }
  @media (min-width: 768px) {
    .narrow {
      display: none;
    }
  }
  .label {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    min-width: 0;
  }
  .reason {
    max-width: 16rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.8em;
    opacity: 0.7;
  }
  /* a DAC player and its switch, side by side */
  .place {
    display: flex;
    align-items: center;
    [role='menuitemradio'] {
      flex: 1;
      width: auto;
      min-width: 0;
    }
    /* why it is not as asked: all of it */
    .reason {
      white-space: normal;
    }
    input.switch {
      min-height: 0;
      margin-inline: 12px;
      cursor: pointer;
      &:disabled {
        opacity: var(--disabled-opacity);
        cursor: default;
      }
    }
  }
  [role='menuitemradio'][aria-disabled='true'] {
    opacity: var(--disabled-opacity);
    cursor: default;
  }
`;
