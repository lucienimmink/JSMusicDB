import { css } from 'lit';

/* Listening history. The period and the source as AdwToggleGroups; the
   numbers of the period in a card; the timeline as bars and the listening
   clock as a table of tinted cells; rankings as boxed lists with a bar
   behind each row. Every bar and cell is sized or tinted from --share (0
   to 1, its part of the largest): no chart library, no canvas. */
export default css`
  :host {
    display: block;
  }
  .history {
    flex-direction: column;
    padding-bottom: var(--app-bottom, 0);
  }

  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.75rem;
    margin: 1rem 0.75rem 0;
  }

  /* AdwToggleGroup: a recessed pill of flat toggles, the current one
     raised. Links for the period (in the address), buttons for the
     source. */
  .toggle-group {
    display: flex;
    gap: 3px;
    padding: 3px;
    border-radius: var(--radius-medium);
    background: var(--background2);
    transition: var(--colour-transition);
    > a,
    > button {
      flex: 1 1 0;
      padding: 0.25rem 0.875rem;
      border: 0;
      border-radius: var(--radius-small);
      background: transparent;
      color: var(--text-color);
      font: inherit;
      font-weight: 700;
      text-align: center;
      text-decoration: none;
      white-space: nowrap;
      cursor: pointer;
      transition: var(--colour-transition);
      &:hover {
        background: var(--hover-bg);
      }
      &:active {
        background: var(--active-bg);
      }
      &:is([aria-current], [aria-pressed='true']) {
        background: var(--background3);
        box-shadow: var(--card-shadow);
      }
      &:focus-visible {
        outline: 2px solid var(--focus-ring);
        outline-offset: -2px;
      }
      @media (forced-colors: active) {
        &:is([aria-current], [aria-pressed='true']) {
          outline: 2px solid Highlight;
          outline-offset: -2px;
        }
      }
    }
    &.small > button {
      padding-inline: 0.625rem;
      font-size: 0.875rem;
    }
  }

  .range,
  .note {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    min-height: 1.5rem;
    margin: 0.75rem 0.75rem 0;
    text-align: center;
  }
  .card,
  .overview,
  .boxed-list {
    margin: 0.75rem 0.75rem 0;
    border-radius: var(--radius-large);
    background: var(--background3);
    box-shadow: var(--card-shadow);
    transition: var(--colour-transition);
    @media (min-width: 768px) {
      margin-inline: 0;
    }
  }

  /* The period's numbers, side by side in one card */
  .overview {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr));
    margin-top: 1.5rem;
    padding: 0;
    > div {
      padding: 1rem;
      text-align: center;
      & + div {
        border-inline-start: 1px solid var(--border-colour);
      }
    }
    dt {
      margin-bottom: 0.25rem;
    }
    dd {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      margin: 0;
      font-size: 1.5rem;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }
  }
  /* the change from the period before: in words, the colour only adds */
  .change {
    font-weight: 400;
    opacity: var(--dim-opacity);
    &.up,
    &.down {
      opacity: 1;
    }
    &.up {
      color: var(--primary);
    }
  }

  /* The top artist, album and track, with their art */
  .highlights {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
    gap: 0.75rem;
    margin: 0.75rem 0.75rem 0;
    padding: 0;
    list-style: none;
    @media (min-width: 768px) {
      margin-inline: 0;
    }
    > li {
      border-radius: var(--radius-large);
      background: var(--background3);
      box-shadow: var(--card-shadow);
      overflow: hidden;
      transition: var(--colour-transition);
    }
    a,
    .item {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      height: 100%;
      box-sizing: border-box;
      padding: 0.75rem;
      color: var(--text-color);
      text-decoration: none;
    }
    a {
      transition: var(--colour-transition);
      &:hover {
        background: var(--hover-bg);
      }
      &:active {
        background: var(--active-bg);
      }
      &:focus-visible {
        outline: 2px solid var(--focus-ring);
        outline-offset: -2px;
      }
    }
    album-art {
      width: 72px;
      height: 72px;
      border-radius: var(--radius-medium);
    }
    .name {
      font-weight: 700;
    }
  }

  /* Wide screens: the timeline and the clock side by side, and the
     rankings in columns */
  .charts,
  .rankings {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    column-gap: 1.5rem;
  }
  @media (min-width: 1024px) {
    .charts {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  @media (min-width: 1400px) {
    .rankings {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
  .view,
  .ranking {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  /* The timeline: a bar per day, month or year, as tall as its share.
     Pointing at a bar shows its count above it. */
  .bars {
    display: grid;
    grid-template-columns: repeat(var(--bars), minmax(0, 1fr));
    align-items: end;
    gap: 2px;
    height: 11rem;
    margin: 0;
    padding: 1.75rem 0.75rem 0.5rem;
    list-style: none;
    > li {
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      gap: 0.25rem;
      height: 100%;
    }
    .bar {
      position: relative;
      /* at least a sliver, so an empty day still shows where it is */
      height: max(2px, calc(var(--share) * (100% - 1.25rem)));
      border-radius: 3px 3px 0 0;
      background: color-mix(in srgb, var(--primary), transparent 25%);
      transition: var(--colour-transition);
      @media (forced-colors: active) {
        background: CanvasText;
      }
    }
    li:hover .bar {
      background: var(--primary);
    }
    li:hover .count {
      opacity: 1;
    }
    .label {
      overflow: hidden;
      font-size: 0.6875rem;
      line-height: 1rem;
      text-align: center;
      white-space: nowrap;
      opacity: var(--dim-opacity);
    }
    /* many bars: every other label */
    &.dense > li:nth-child(even) .label {
      visibility: hidden;
    }
  }
  /* A tooltip-like pill above a bar or a cell of the clock, on hover */
  .bars .count,
  .clock .tip {
    position: absolute;
    bottom: calc(100% + 0.25rem);
    left: 50%;
    translate: -50% 0;
    z-index: 1;
    padding: 0.125rem 0.375rem;
    border-radius: var(--radius-small);
    background: var(--background3);
    box-shadow: var(--dialog-shadow);
    color: var(--text-color);
    font-size: 0.75rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    opacity: 0;
    pointer-events: none;
    transition:
      var(--colour-transition),
      opacity 0.2s ease-out;
  }
  @media (prefers-reduced-motion: reduce) {
    .bars .count,
    .clock .tip {
      transition: var(--colour-transition);
    }
  }

  /* The listening clock: weekdays against hours, a cell darker the more
     was scrobbled then. A real table: screen readers read its numbers. */
  .clock-card {
    /* room above the first row for its tooltip, inside the scrolling card */
    padding: 1.75rem 0.75rem 0.75rem;
    overflow-x: auto;
  }
  .clock {
    width: 100%;
    min-width: 20rem;
    border-collapse: separate;
    border-spacing: 2px;
    table-layout: fixed;
    th {
      font-size: 0.6875rem;
      font-weight: 400;
      opacity: var(--dim-opacity);
    }
    thead th {
      text-align: start;
      white-space: nowrap;
      &.quiet {
        color: transparent;
      }
    }
    tbody th {
      width: 2.5rem;
      padding-inline-end: 0.25rem;
      text-align: end;
      abbr {
        text-decoration: none;
      }
    }
    td {
      position: relative;
      height: 1.25rem;
      border-radius: 3px;
      background: color-mix(
        in srgb,
        var(--primary) calc(var(--share) * 100%),
        var(--background2)
      );
      transition: var(--colour-transition);
      @media (forced-colors: active) {
        border: 1px solid CanvasText;
      }
    }
  }

  .clock td:hover {
    outline: 2px solid var(--text-color);
    outline-offset: -1px;
    .tip {
      opacity: 1;
    }
  }
  /* the first and last hours: the tooltip lines up with the cell's edge,
     so it stays inside the card */
  .clock td:nth-child(-n + 4) .tip {
    left: 0;
    translate: none;
  }
  .clock td:nth-last-child(-n + 3) .tip {
    left: auto;
    right: 0;
    translate: none;
  }

  /* Rankings: a bar behind each row, its share of the most played */
  .boxed-list {
    padding: 0;
    list-style: none;
    overflow: hidden;
    > li + li {
      border-top: 1px solid var(--border-colour);
    }
    > li {
      position: relative;
      &::before {
        content: '';
        position: absolute;
        inset: 0 auto 0 0;
        width: calc(var(--share, 0) * 100%);
        background: var(--primary-subtle);
        pointer-events: none;
        transition: var(--colour-transition);
      }
      @media (forced-colors: active) {
        &::before {
          border-inline-end: 2px solid CanvasText;
        }
      }
      > a,
      > .item {
        position: relative;
        display: flex;
        align-items: center;
        gap: 0.75rem;
        min-height: 3.5rem;
        box-sizing: border-box;
        padding: 0.5rem 1rem 0.5rem 0.75rem;
        color: var(--text-color);
        text-decoration: none;
      }
      > a {
        transition: var(--colour-transition);
        &:hover {
          background: var(--hover-bg);
        }
        &:active {
          background: var(--active-bg);
        }
        &:focus-visible {
          outline: 2px solid var(--focus-ring);
          outline-offset: -2px;
        }
      }
      /* not in the collection: dimmed, and nowhere to go */
      &.missing .item > :not(.rank) {
        opacity: var(--dim-opacity);
      }
    }
  }
  /* the first rows; the rest after Show more */
  .ranking li:nth-child(n + 11) {
    display: none;
  }
  .ranking:has(.more input:checked) li {
    display: block;
  }
  .rank {
    flex: none;
    min-width: 1.5rem;
    text-align: end;
    font-variant-numeric: tabular-nums;
    opacity: var(--dim-opacity);
  }
  album-art {
    flex: none;
    width: 40px;
    height: 40px;
    border-radius: var(--radius-small);
    overflow: hidden;
  }
  .text {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    > span {
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
  }
  .plays {
    flex: none;
    font-variant-numeric: tabular-nums;
    /* below the names of a highlight: as wide as its text */
    .text > & {
      align-self: start;
      margin-top: 0.25rem;
    }
  }

  /* Show more: a checkbox, so the list opens without script */
  .more {
    align-self: center;
    margin-top: 0.75rem;
    input {
      position: absolute;
      opacity: 0;
      pointer-events: none;
    }
    &:has(input:focus-visible) {
      outline: 2px solid var(--focus-ring);
      outline-offset: 2px;
    }
    .hide,
    &:has(input:checked) .show {
      display: none;
    }
    &:has(input:checked) .hide {
      display: inline;
    }
  }

  .empty,
  .failed {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1rem;
    margin: 2rem 1rem;
    text-align: center;
    p {
      margin: 0;
    }
  }
`;
