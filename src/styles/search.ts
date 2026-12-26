import { css } from 'lit';
import { focusRingInside } from './focus-ring';

export default css`
  .container {
    display: block;
  }
  ol {
    list-style: none;
    margin: 0 0 20px;
    padding: 0;
    width: 100%;
    li {
      display: block;
      height: 70px;
      border-top: 1px solid var(--border-colour);
      box-sizing: border-box;
      width: 100%;
    }
    app-link {
      display: flex;
      padding: 10px 1rem;

      &:hover {
        background: var(--hover-bg);
      }
      &:active {
        background: var(--active-bg);
      }
    }
  }
  /* no line under a heading: rows are separated from each other only */
  .header,
  .header + li {
    border-top-color: transparent;
  }
  album-art {
    width: 50px;
    height: 50px;
    margin-right: 10px;
    flex-grow: 0;
    border: 1px solid var(--background2);
    border-radius: var(--radius-small);
  }
  .details {
    flex-grow: 1;
    display: flex;
    flex-direction: column;
    max-width: calc(100vw - 80px);
    .artist,
    .album {
      display: block;
      white-space: nowrap;
      text-overflow: ellipsis;
      overflow: hidden;
    }
  }
  .track:focus-visible {
    ${focusRingInside}
  }
  .track {
    display: flex;
    flex-direction: row;
    box-sizing: border-box;
    border-top: 1px solid var(--border-colour);
    padding: 0.5rem 1rem;
    min-height: 60px;
    width: 100%;
    cursor: pointer;
    &:hover {
      background: var(--hover-bg);
    }
    &:active {
      background: var(--active-bg);
    }
    .title {
      flex-grow: 1;
    }
    .time {
      flex-grow: 0;
      text-align: end;
      width: 65px;
      min-width: 65px;
      font-variant-numeric: tabular-nums;
      font-family: inherit;
    }
  }
`;
