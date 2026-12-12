import { css } from 'lit';

export default css`
  .container {
    display: block;
  }
  /* section headings without a line under them */
  .header {
    border-bottom: 0;
    margin-bottom: 0;
  }
  ol {
    list-style: none;
    margin: 0 0 20px;
    padding: 0;
    width: 100%;
    > a {
      text-decoration: none;
      color: var(--text-color, #fff);
      &:hover {
        background: var(--hover-bg);
      }
    }
    .album-art,
    album-art {
      margin-right: 1rem;
      flex-grow: 0;
      width: 70px;
      aspect-ratio: 1 / 1;
      height: 70px;
      border: 1px solid var(--background2);
      border-radius: var(--radius-small);
    }
    .details {
      flex-grow: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }
    .time {
      flex-grow: 0;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      width: 70px;
      min-width: 70px;
      white-space: nowrap;
      justify-content: center;
      font-variant-numeric: tabular-nums;
      font-family: inherit;
      text-transform: capitalize;
    }
    .playing {
      color: var(--primary);
    }
    .heart {
      display: inline-block;
      border-radius: var(--radius-small);
      width: 17px;
      height: 17px;
      padding: 5px;
      background: var(--primary-subtle);
      color: var(--loved-track-color);
      position: absolute;
      top: -8px;
      right: -1px;
    }
  }
  ol > a,
  li {
    display: flex;
    min-height: 75px;
    border-bottom: 1px solid var(--border-colour);
    box-sizing: border-box;
    width: 100%;
    padding: 10px 1rem;
    > div {
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }
  }
  li {
    transition:
      filter 0.2s ease-in-out,
      opacity 0.2s ease-in-out;
    &.dummy {
      filter: blur(4px);
      opacity: 0.8;
    }
    > a:hover {
      background: var(--hover-bg);
    }
  }
  /* Recently listened, as a libadwaita boxed list: a card of rows with a
     small album art, the track and album, and when it was played. */
  ol.recent {
    box-sizing: border-box;
    width: auto;
    margin: 0.75rem 0.75rem 2rem;
    overflow: hidden;
    border-radius: var(--radius-large);
    background: var(--background3);
    box-shadow: var(--card-shadow);
    transition: var(--colour-transition);
    @media (min-width: 768px) {
      margin-inline: 0;
    }
    li {
      align-items: center;
      gap: 0.75rem;
      min-height: 64px;
      padding: 0.5rem 1rem;
      &:last-child {
        border-bottom: 0;
      }
    }
    .album-art,
    album-art {
      width: 48px;
      height: 48px;
      margin-right: 0;
      border: 0;
      border-radius: var(--radius-small);
      overflow: hidden;
    }
    .details {
      min-width: 0;
      gap: 0.125rem;
    }
    /* the name is cut short, the loved heart after it never is */
    .title {
      display: flex;
      align-items: center;
      min-width: 0;
    }
    .name {
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .heart {
      position: static;
      flex: none;
      display: inline-block;
      width: 0.875rem;
      height: 0.875rem;
      margin-inline-start: 0.375rem;
      padding: 0;
      background: none;
      vertical-align: -0.1em;
    }
    .time {
      width: auto;
    }
  }
  .grid {
    display: flex;
    flex-wrap: wrap;
    margin: var(--distance) 0 3rem;
    justify-content: center;
    --distance: 3vw;
    gap: var(--distance);
    @media (min-width: 768px) {
      --distance: 16px;
    }
  }
  .hq-icon {
    width: 1em;
    display: inline-block;
    position: relative;
    top: 0.1em;
  }
  album-in-grid {
    display: block;
    transition: transform 0.2s ease-in-out;
    @media (min-width: 768px) {
      &:nth-child(9),
      &:nth-child(10),
      &:nth-child(11),
      &:nth-child(12) {
        display: none;
      }
    }
    @media (min-width: 1024px) {
      &:nth-child(9),
      &:nth-child(10) {
        display: block;
      }
    }
    @media (min-width: 1400px) {
      &:nth-child(11),
      &:nth-child(12) {
        display: block;
      }
    }
  }
`;
