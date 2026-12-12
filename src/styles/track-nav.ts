import { css } from 'lit';

export default css`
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
    border-inline: 1px solid transparent;
    border-bottom: 1px solid var(--border-colour);
    /* phones: a little smaller and closer to the edge, so more of a long
       title fits */
    @media (max-width: 575.98px) {
      padding-inline: 0.75rem;
      font-size: 0.9375rem;
    }
    &:not(.album-track):hover {
      background-color: var(--hover-bg);
    }
    &.active {
      /* a list can drop the playing row's hairline */
      border-bottom-color: var(--track-active-border, var(--border-colour));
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
  .active .if-active {
    display: inline;
  }
`;
