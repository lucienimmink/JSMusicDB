import { css } from 'lit';
import { squareArt } from './square-art';
import { focusRing, focusRingInside } from './focus-ring';
import { listHeading } from './list-heading';

/*
 * The column browser, in libadwaita style: three panes side by side like an
 * AdwNavigationSplitView, each with a header bar title and a navigation
 * sidebar list, above the playlist as a preferences-style page, with an
 * AdwPaned-like divider between them. The layout is CSS; dragging the divider
 * only sets --split.
 */
export default css`
  :host {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    color: var(--text-color);
    /* following the playing track scrolls smoothly; see follow-scroll.ts */
    --follow-scroll: smooth;
    @media (prefers-reduced-motion: reduce) {
      --follow-scroll: auto;
    }
  }

  /* The panes, above the playlist: --split percent of the viewport, a third
     to start with. The playlist takes the rest. */
  .columns {
    display: grid;
    grid-template-columns:
      minmax(12rem, 1fr) minmax(16rem, 1.25fr)
      minmax(18rem, 1.5fr);
    flex: none;
    block-size: calc(var(--split, 33) * 1dvh);
    min-block-size: 9rem;
    max-block-size: calc(100% - 6rem);
    overflow: hidden;
  }

  /* The divider: a hairline with a wider grip to drag, and a handle */
  .divider {
    position: relative;
    flex: none;
    block-size: 1px;
    background: var(--border-colour);
    cursor: row-resize;
    touch-action: none;
    outline: none;
    z-index: 1;
    &::before {
      content: '';
      position: absolute;
      inset: -0.375rem 0;
    }
    &::after {
      content: '';
      position: absolute;
      inset-inline-start: 50%;
      top: 50%;
      width: 2.5rem;
      height: 0.25rem;
      translate: -50% -50%;
      border-radius: 9999px;
      background: var(--text-color);
      opacity: 0.2;
      transition:
        opacity var(--motion-fast) var(--state-easing),
        background-color var(--motion-fast) var(--state-easing);
    }
    &:hover::after,
    &:active::after {
      opacity: 0.45;
    }
    &:focus-visible::after {
      background: var(--focus-ring);
      opacity: 1;
    }
  }
  .column {
    /* a title row, and below it the filter: the same height in every
       column, so the shade lines up */
    --column-header-height: 5.875rem;
    --undershoot-top: var(--column-header-height);
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    & + & {
      border-inline-start: 1px solid var(--border-colour);
    }
  }

  /* Each pane's header bar is frosted glass (.frosted-glass) over its list,
     which scrolls underneath it, with the sidebar's shade below and a larger
     title, centred and cut off with an ellipsis. Artists and albums have a
     filter below the title, a search entry as in a GtkSearchBar. */
  .column-header {
    position: absolute;
    inset: 0 0 auto;
    z-index: 2;
    display: grid;
    grid-template-rows: 3.25rem auto;
    align-items: center;
    justify-items: var(--title-align);
    box-sizing: border-box;
    /* exact, whatever the font makes of the filter: the undershoot's line
       is right below it */
    height: var(--column-header-height);
    padding: 0 0.75rem 0.625rem;
    border-bottom: 1px solid var(--sidebar-shade);
    transition: var(--colour-transition);
    h2 {
      max-width: 100%;
      margin: 0;
      overflow: hidden;
      font-size: 1.125rem;
      font-weight: var(--title-weight);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }
  /* The title with plugins' buttons beside it, for the artist or album:
     the title gives way to them when the column is narrow */
  .column-header .title {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    max-width: 100%;
    min-width: 0;
    plugin-page-actions {
      display: flex;
      flex: none;
      gap: 0.5rem;
      &:not([has-actions]) {
        display: none;
      }
    }
  }
  .filter {
    position: relative;
    inline-size: 100%;
    svg {
      position: absolute;
      inset-inline-start: 0.625rem;
      top: 50%;
      width: 16px;
      translate: 0 -50%;
      opacity: 0.6;
      pointer-events: none;
    }
    input {
      padding-block: 0.25rem;
      padding-inline-start: 2.125rem;
      font-size: 0.9375rem;
      &:disabled {
        opacity: var(--dim-opacity);
      }
    }
  }

  /* A pane's list is a navigation sidebar, and scrolls on its own: under the
     header, which the padding keeps clear of the first and the keyboard's
     row */
  [role='listbox'] {
    flex: 1;
    min-height: 0;
    margin: 0;
    padding: var(--column-header-height) 0 0.375rem;
    scroll-padding-top: var(--column-header-height);
    overflow-y: auto;
    scrollbar-width: var(--scrollbar-width);
    scroll-timeline: --undershoot block;
    list-style: none;
    outline: none;
    overscroll-behavior: contain;
  }
  [role='option'] {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    box-sizing: border-box;
    min-height: var(--list-row-height);
    margin: 0.125rem 0.375rem;
    padding: 0.375rem 0.625rem;
    border-radius: var(--radius-small);
    cursor: pointer;
    user-select: none;
    /* already the ring's colour, so moving the keyboard position does not
       fade it in from the text colour */
    outline-color: var(--focus-ring);
    transition: var(--colour-transition);
    &:hover,
    &[data-menu] {
      background-color: var(--hover-bg);
    }
    &:active {
      background-color: var(--active-bg);
    }
    /* selected like the app's side menu: neutral, unless a skin has the
       accent */
    &[aria-selected='true'] {
      --dim-opacity: var(--selected-dim-opacity);
      background-color: var(--selected-bg);
      background-image: linear-gradient(
        var(--selected-line),
        var(--selected-line)
      );
      background-repeat: no-repeat;
      background-position: left;
      background-size: 3px 16px;
      &:dir(rtl) {
        background-position: right;
      }
      color: var(--selected-color);
      font-weight: var(--selected-weight);
      &:hover {
        background-color: var(--selected-hover-bg);
      }
    }
  }
  /* The virtualizer positions its rows absolutely: give them the full width */
  #artists > * {
    box-sizing: border-box;
    inline-size: 100%;
  }
  #artists > [role='option'] {
    inline-size: calc(100% - 0.75rem);
  }
  /* The virtualizer places its rows itself and ignores the list's padding,
     but honours the first row's top margin: that keeps it clear of the
     header */
  #artists {
    padding-top: 0;
  }
  #artists > .first {
    margin-top: var(--column-header-height);
  }
  [role='listbox']:focus {
    --selected-bg: var(--selected-focus-bg);
    --selected-hover-bg: var(--selected-focus-hover-bg);
    --selected-color: var(--selected-focus-color);
    --selected-dim-opacity: var(--selected-focus-dim-opacity);
  }
  /* The keyboard position, shown only while the list has keyboard focus */
  [role='listbox']:focus-visible [data-active] {
    ${focusRingInside}
  }

  /* Disc headings, like the album page's */
  .header {
    box-sizing: border-box;
    ${listHeading}
    padding: 1rem 1rem 0.375rem;
    color: var(--heading-color, var(--text-color));
    font-size: var(--heading-size, 1rem);
    font-weight: var(--heading-weight, var(--strong-weight));
  }
  /* Letters stand apart from the artists: large, in the accent colour, with
     room above, unless the skin has another look for headings. Choosing one opens the jump list. */
  .header.letter {
    column-gap: 0.5rem;
    padding: 1.25rem 1rem 0.25rem;
    font-size: var(--heading-size, 1.375rem);
    font-weight: var(--heading-weight, var(--title-weight));
    line-height: 1.2;
    opacity: 1;
    button {
      all: unset;
      margin-inline-start: -0.375rem;
      padding: 0 0.375rem;
      border-radius: var(--radius-small);
      color: var(--heading-color, var(--primary));
      cursor: pointer;
      transition: var(--colour-transition);
      &:hover {
        background-color: var(--hover-bg);
      }
      &:focus-visible {
        outline: var(--focus-width) solid var(--focus-ring);
      }
    }
    .small {
      font-size: 0.8125rem;
      font-weight: 400;
    }
  }
  .name,
  .album-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .details {
    display: grid;
    gap: 0.125rem;
    min-width: 0;
  }
  .details .small {
    font-weight: 400;
  }
  .count {
    margin-inline-start: auto;
    font-weight: 400;
    font-variant-numeric: tabular-nums;
  }
  album-art {
    flex: none;
    width: 40px;
    height: 40px;
    border-radius: var(--radius-small);
    overflow: hidden;
    box-shadow: 0 0 0 1px var(--border-colour);
  }

  /* An empty pane says what to do, centred like a status page */
  .empty {
    display: grid;
    place-items: center;
    flex: 1;
    margin: 0;
    padding: calc(var(--column-header-height) + 1rem) 1rem 1rem;
    text-align: center;
    opacity: var(--dim-opacity);
  }

  /* Tracks reuse the album page's rows, with their own padding and hairline */
  .track-option {
    margin-block: 0;
    padding: 0;
    overflow: hidden;
    track-in-list {
      flex: 1;
      min-width: 0;
      /* the playing row has no hairline below it */
      --track-active-border: transparent;
    }
  }

  /* The tracks' header has no filter: it shows the album at a glance
     instead, its art beside both rows, the title above and a line of facts
     below where the filter would be. The rows keep their height, so the
     titles still line up across the columns. */
  .column-header.with-album {
    grid-template-columns: auto minmax(0, 1fr);
    column-gap: 0.75rem;
    padding-inline-start: 0.625rem;
    .title,
    .facts {
      justify-self: start;
    }
  }
  .header-art {
    grid-row: 1 / span 2;
    align-self: end;
    width: 4.625rem;
    height: 4.625rem;
    box-shadow: var(--card-shadow);
    cursor: pointer;
    &:focus-visible {
      ${focusRing}
    }
    /* the large art in the overlay takes over its transition name */
    #column-tracks:has(album-art-overlay[open]) & {
      view-transition-name: none !important;
    }
  }
  .facts {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    opacity: var(--dim-opacity);
    font-variant-numeric: tabular-nums;
  }

  .playlist-pane {
    flex: 1;
    min-height: 0;
  }
  browse-playlist {
    height: 100%;
  }

  /* Three panes need a wide window: below the app's desktop breakpoint the
     page only says so. */
  .too-narrow {
    display: none;
    margin: 2rem 1rem;
  }
  @media (width < 1024px) {
    .columns,
    .playlist-pane {
      display: none;
    }
    .too-narrow {
      display: block;
    }
  }
  @container style(--art-grows: page) {
    .header-art[part] {
      ${squareArt}
    }
  }
`;
