import { css } from 'lit';

export default css`
  .container {
    display: block;
  }
  ol {
    list-style: none;
    margin: 0 0 20px;
    padding: 0;
    width: 100%;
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
      filter var(--motion-fast) var(--fade-easing),
      opacity var(--motion-fast) var(--fade-easing);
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
      /* the last one that stays: its line is unseen but keeps its height, so
         the list doesn't jump when another row becomes the last */
      &:not(:has(~ li:not([hidden]))) {
        border-bottom-color: transparent;
      }
      /* A row opens to its height as it fades in, and closes as it leaves:
         the others move along. A skin says how (--row-*). */
      interpolate-size: allow-keywords;
      transform-origin: top;
      transition:
        filter var(--motion-fast) var(--fade-easing),
        opacity var(--row-motion) var(--fade-easing),
        block-size var(--row-motion) var(--row-easing),
        min-height var(--row-motion) var(--row-easing),
        padding var(--row-motion) var(--row-easing),
        border-width var(--row-motion) var(--row-easing),
        translate var(--row-motion) var(--row-easing),
        scale var(--row-motion) var(--row-easing),
        display var(--row-motion) allow-discrete;
      &[hidden] {
        display: none;
        overflow: clip;
        block-size: 0;
        min-height: 0;
        padding-block: 0;
        border-bottom-width: 0;
        opacity: 0;
        translate: 0 var(--row-shift);
        scale: var(--row-scale);
      }
      @media (prefers-reduced-motion: reduce) {
        transition: none;
      }
    }
    /* As the listens come in, the placeholders clear up from the top down. The
       last one is done after --motion too. */
    &:not(.live) li {
      --step: calc(var(--motion) / 10);
      transition-duration: calc(var(--motion) * 0.6);
      transition-delay: min(
        (sibling-index() - 1) * var(--step),
        var(--motion) * 0.4
      );
    }
    &.live li {
      @starting-style {
        block-size: 0;
        min-height: 0;
        padding-block: 0;
        border-bottom-width: 0;
        opacity: 0;
        translate: 0 var(--row-shift);
        scale: var(--row-scale);
      }
    }
    /* "Playing" makes way for the time it was */
    .time > span {
      transition: opacity var(--row-motion) var(--fade-easing);
      @media (prefers-reduced-motion: reduce) {
        transition: none;
      }
    }
    &.live .time > span {
      @starting-style {
        opacity: 0;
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
  /* two rows of --columns: keep these in step with .grid's breakpoints */
  album-in-grid {
    display: block;
    min-width: 0;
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
