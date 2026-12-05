import { css } from 'lit';

export default css`
  ::-moz-selection {
    background-color: var(--primary);
    color: var(--letter-color);
  }
  ::selection {
    background-color: var(--primary);
    color: var(--letter-color);
  }
  .track {
    display: flex;
    width: 100%;
    flex-direction: row;
    box-sizing: border-box;
    padding: 0.5rem 1rem;
    min-height: 60px;
    border-left: 1px solid transparent;
    border-right: 1px solid transparent;
    border-bottom: 1px solid var(--border-colour);

    &:not(.album-track):hover {
      background-color: var(--hover-bg);
    }
    &.active {
      background-color: var(--primary-subtle) !important;
      color: var(--primary);
      font-weight: 700;

      .num svg {
        width: 15px;
      }
      .info {
        opacity: 1;
      }
    }
    &:hover .info {
      opacity: 1;
    }
  }
  .num {
    flex-grow: 0;
    width: 35px;
    min-width: 35px;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    /* room for "disc • track", e.g. "2 • 12"; the play/pause icon of the
       active row keeps the same width so the titles stay aligned */
    &.with-disc {
      width: 4rem;
      min-width: 4rem;
    }
  }
  .title {
    flex-grow: 1;
    svg {
      display: inline-block;
      width: 10px;
    }
  }
  .info {
    flex-grow: 0;
    width: 35px;
    min-width: 35px;
    text-align: end;
    opacity: 0;
    transition: opacity 0.2s ease-in-out;
  }
  .time {
    flex-grow: 0;
    text-align: end;
    width: 45px;
    min-width: 45px;
    font-variant-numeric: tabular-nums;
    font-family: inherit;
  }
  .if-active {
    display: none;
  }
  svg {
    width: 15px;
    display: block;
    margin-top: 6px;
  }
  .active {
    .if-active {
      display: inline;
    }
  }
`;
