import { css } from 'lit';
import { flatButton } from './flat-button';
import { focusRingInside } from './focus-ring';

/* A track row as an activatable AdwActionRow: the number as a prefix, the
   title over a dimmed subtitle, the time and a menu button as suffixes, all
   centred in the row's height. The playing row is tinted with the accent,
   its title in bold. A skin can change what is in the row, in which order and
   how wide, and give the artist, album and file type columns: --track-… */
export default css`
  :host {
    display: block;
    /* columns depend on the row's own width: a list can be in a narrow pane */
    container-type: inline-size;
  }
  /* every other row, over its card; its list says which. A property, so that
     hover, press and the playing row go before it */
  :host([striped]) {
    --row-bg: var(--track-stripe-bg);
  }
  ::selection {
    background-color: var(--primary);
    color: var(--letter-color);
  }
  .track {
    position: relative;
    display: flex;
    align-items: center;
    gap: 0.125rem var(--track-gap);
    box-sizing: border-box;
    min-height: var(--track-height);
    /* the menu button sits close to the end, as a row's suffix button */
    padding-block: var(--track-padding-block);
    padding-inline: var(--track-padding-inline);
    border-bottom: 1px solid var(--track-line);
    border-radius: var(--track-radius);
    transition: var(--colour-transition);
    /* phones: a little smaller, as the room around it is (base.css) */
    @media (max-width: 575.98px) {
      font-size: 0.9375rem;
    }
    background-color: var(--row-bg, transparent);
    /* in a listbox its option shows hover and press */
    &:not(.in-listbox) {
      &:hover {
        background-color: var(--hover-bg);
      }
      &:has(.activate:active) {
        background-color: var(--active-bg);
      }
    }
    &.active {
      /* a list can drop the playing row's hairline */
      border-bottom-color: var(--track-active-border, var(--track-line));
      background-color: var(--track-active-bg);
      color: var(--primary);
      &:not(.in-listbox):hover {
        background-color: color-mix(
          in srgb,
          var(--track-active-bg),
          currentColor 6%
        );
      }
      .title {
        font-weight: var(--strong-weight);
      }
    }
  }

  /* the prefix: the track number (and disc), or the playing state */
  .num {
    flex: 0 0 auto;
    order: var(--track-number-order);
    display: flex;
    justify-content: flex-end;
    width: var(--track-number-width);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    opacity: var(--dim-opacity);
    &.with-disc {
      width: calc(2 * var(--track-number-width));
    }
    .active & {
      opacity: 1;
    }
  }
  .state {
    display: inline-grid;
    place-items: center;
    svg {
      width: 0.875rem;
      height: 0.875rem;
    }
    .title & {
      margin-inline-end: 0.375rem;
      vertical-align: -0.0625rem;
    }
  }

  /* in the title of a numbered row only when the number is left out */
  .title .state.no-number {
    display: none;
  }

  .text {
    flex: 1 1 auto;
    order: var(--track-title-order);
    min-width: 0;
    display: grid;
    gap: 0.125rem;
  }
  .title,
  .subtitle {
    overflow-wrap: anywhere;
  }
  .subtitle {
    font-size: var(--track-details-size);
    opacity: var(--dim-opacity);
    &.empty {
      display: none;
    }
  }
  /* a dropped track's label: above the row's button, so it opens itself */
  dropped-label {
    position: relative;
    z-index: 1;
  }
  /* the title as the row's button: it stretches over the whole row, so a
     click anywhere on it, Enter and Space play the track */
  .activate {
    display: inline;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
    &::after {
      content: '';
      position: absolute;
      inset: 0;
    }
    &:focus-visible {
      outline: none;
      &::after {
        ${focusRingInside}
      }
    }
  }

  /* a suffix: the duration over the time played or the file type */
  .time {
    flex: 0 0 auto;
    order: var(--track-time-order);
    width: var(--track-time-width);
    display: grid;
    justify-items: end;
    gap: 0.125rem;
    font-variant-numeric: tabular-nums;
    opacity: var(--dim-opacity);
    .active & {
      opacity: 1;
    }
  }
  .time-below {
    font-size: 0.875rem;
  }
  /* the file type as a column */
  .type {
    display: none;
  }

  /* view-more-symbolic at the end of the row, as in a song row of GNOME
     Music: a flat, circular button opening the track's menu. It sits above
     the row's stretched button. */
  ${flatButton('.menu-button', { round: true, size: '2.25rem' })}
  .menu-button {
    order: var(--track-menu-order);
    svg {
      width: 1rem;
      height: 1rem;
    }
  }

  /* Columns: the texts are in the row itself, so that each has its place in the
     order. Tags go on a line of their own, to keep the columns in line. */
  @container style(--track-details: columns) and (min-width: 40rem) {
    .track {
      flex-wrap: wrap;
      align-content: center;
      min-height: var(--track-columns-height);
      padding-block: var(--track-columns-padding-block);
    }
    .text,
    .subtitle,
    .subtitle.empty {
      display: contents;
    }
    .separator,
    .time .file-type {
      display: none;
    }
    .title,
    .artist,
    .album {
      min-width: 0;
      overflow-x: clip;
      text-overflow: ellipsis;
      white-space: var(--track-columns-wrap);
    }
    .title {
      /* the playing state stays whole, and the title itself is cut off */
      display: flex;
      align-items: center;
      flex: var(--track-title-flex);
      order: var(--track-title-order);
    }
    .artist {
      flex: var(--track-artist-flex);
      order: var(--track-artist-order);
    }
    .album {
      flex: var(--track-album-flex);
      order: var(--track-album-order);
    }
    .type {
      display: block;
      flex: 0 0 auto;
      order: var(--track-type-order);
      width: var(--track-type-width);
    }
    .artist,
    .album,
    .type {
      font-size: var(--track-columns-details-size);
    }
    .artist,
    .album,
    .type {
      opacity: var(--dim-opacity);
      .active & {
        opacity: 1;
      }
    }
    .tags {
      flex: 0 0 100%;
      order: 100;
    }
    .title .state {
      flex: 0 0 auto;
    }
    .title .label {
      min-width: 0;
      overflow-x: clip;
      text-overflow: ellipsis;
      white-space: inherit;
    }
    /* as wide in every row, whatever the duration, and the playing row, with
       two times, as high as the others */
    .time {
      min-width: 4.25rem;
      gap: 0;
      line-height: 1.1;
    }
  }

  /* what a skin leaves out */
  @container style(--track-number: none) {
    .num {
      display: none;
    }
    .title .state.no-number {
      display: inline-grid;
    }
  }
  @container style(--track-artist: none) {
    .artist,
    .separator {
      display: none;
    }
  }
  @container style(--track-album: none) {
    .album,
    .separator {
      display: none;
    }
  }
  @container style(--track-type: none) {
    .type,
    .time .file-type {
      display: none;
    }
  }
  @container style(--track-time: none) {
    .time {
      display: none;
    }
  }

  /* the menu is in the row, but not of it: plain text, not the playing
     row's colour and weight */
  [popover] {
    font-weight: 400;
    text-align: start;
    /* opened with the right mouse button: at the pointer */
    &.at-pointer {
      position-anchor: --track-pointer;
      position-area: block-end span-inline-end;
      margin: 0;
    }
  }
  .at {
    position: absolute;
    left: var(--at-x, 0);
    top: var(--at-y, 0);
    width: 1px;
    height: 1px;
    /* not hidden: the menu would be too */
    pointer-events: none;
    anchor-name: --track-pointer;
  }
  /* the bars that cover the page, for a row that gets the focus */
  :host {
    scroll-margin-block: calc(var(--app-top, var(--headerbar-height)) + 3rem)
      calc(var(--app-bottom, 0px) + 0.5rem);
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
`;
