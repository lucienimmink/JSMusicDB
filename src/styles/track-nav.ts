import { css } from 'lit';

/* A track row as an activatable AdwActionRow: the number as a prefix, the
   title over a dimmed subtitle, the time and a menu button as suffixes, all
   centred in the row's height. The playing row is tinted with the accent,
   its title in bold. */
export default css`
  :host {
    display: block;
  }
  ::selection {
    background-color: var(--primary);
    color: var(--letter-color);
  }
  .track {
    position: relative;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    box-sizing: border-box;
    min-height: 3.5rem;
    /* the menu button sits close to the end, as a row's suffix button */
    padding-block: 0.375rem;
    padding-inline: 0.875rem 0.375rem;
    border-bottom: 1px solid var(--border-colour);
    transition: var(--colour-transition);
    /* phones: a little smaller, so more of a long title fits */
    @media (max-width: 575.98px) {
      gap: 0.5rem;
      padding-inline-start: 0.75rem;
      font-size: 0.9375rem;
    }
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
      border-bottom-color: var(--track-active-border, var(--border-colour));
      background-color: var(--primary-subtle);
      color: var(--primary);
      &:not(.in-listbox):hover {
        background-color: color-mix(
          in srgb,
          var(--primary-subtle),
          currentColor 6%
        );
      }
      .title {
        font-weight: 700;
      }
    }
  }

  /* the prefix: the track number (and disc), or the playing state */
  .num {
    flex: 0 0 auto;
    display: flex;
    justify-content: flex-end;
    width: 1.75rem;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
    opacity: var(--dim-opacity);
    &.with-disc {
      width: 3.5rem;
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

  .text {
    flex: 1 1 auto;
    min-width: 0;
    display: grid;
    gap: 0.125rem;
  }
  .title,
  .subtitle {
    overflow-wrap: anywhere;
  }
  .subtitle {
    font-size: 0.875rem;
    opacity: var(--dim-opacity);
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
        outline: 2px solid var(--focus-ring);
        outline-offset: -2px;
      }
    }
  }

  /* a suffix: the duration over the time played or the file type */
  .time {
    flex: 0 0 auto;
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

  /* view-more-symbolic at the end of the row, as in a song row of GNOME
     Music: a flat, circular button opening the track's menu. It sits above
     the row's stretched button. */
  .menu-button {
    position: relative;
    flex: 0 0 auto;
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: inherit;
    cursor: pointer;
    transition: var(--colour-transition);
    &:hover {
      background-color: color-mix(in srgb, currentColor 10%, transparent);
    }
    &:active,
    &:has(+ :popover-open) {
      background-color: color-mix(in srgb, currentColor 20%, transparent);
    }
    &:focus-visible {
      outline: 2px solid var(--focus-ring);
      outline-offset: 2px;
    }
    svg {
      width: 1rem;
      height: 1rem;
    }
  }
  /* the menu is in the row, but not of it: plain text, not the playing
     row's colour and weight */
  [popover] {
    font-weight: 400;
    text-align: start;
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
