import { css } from 'lit';

export default css`
  .container {
    display: block;
  }
  /* This week before its code has loaded: the height of its heading and cards
     (history-panel.ts), so what is below it stays where it is */
  history-panel:not(:defined) {
    display: block;
    height: 206px;
    @media (min-width: 768px) {
      height: 190px;
    }
  }
  /* a heading with a link to more at its end, such as Listening history */
  .header.with-link {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
  }
  .header-link {
    font-size: 0.875rem;
    font-weight: 700;
    color: var(--primary);
    text-decoration: none;
    border-radius: var(--radius-small);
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
    .placeholder {
      box-sizing: border-box;
      background: var(--background-album-art);
      fill: none;
      stroke: var(--default-art-color);
      stroke-width: 4;
      stroke-linecap: round;
      stroke-linejoin: round;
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
  /* Recently added: always two rows. The container has a set width at each
     breakpoint, so each has its own number of columns, and only the albums
     for two rows show (the page loads 12: enough for 6 columns). */
  .grid {
    --columns: 2;
    --distance: 3vw;
    display: grid;
    grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
    gap: var(--distance);
    margin: var(--distance) 0 3rem;
    /* the page has no side padding on narrow screens */
    padding-inline: var(--distance);
    @media (min-width: 768px) {
      --columns: 4;
      --distance: 16px;
      padding-inline: 0;
    }
    @media (min-width: 1024px) {
      --columns: 5;
    }
    @media (min-width: 2040px) {
      --columns: 6;
    }
  }
  .hq-icon {
    width: 1em;
    display: inline-block;
    position: relative;
    top: 0.1em;
  }
  /* two rows of --columns: keep these in step with .grid's breakpoints */
  album-in-grid {
    display: block;
    min-width: 0;
    transition: transform 0.2s ease-in-out;
    &:nth-child(n + 5) {
      display: none;
    }
    @media (min-width: 768px) {
      &:nth-child(-n + 8) {
        display: block;
      }
    }
    @media (min-width: 1024px) {
      &:nth-child(-n + 10) {
        display: block;
      }
    }
    @media (min-width: 2040px) {
      &:nth-child(-n + 12) {
        display: block;
      }
    }
  }
`;
