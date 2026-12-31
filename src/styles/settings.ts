import { css } from 'lit';
import { focusRingInside } from './focus-ring';

/* AdwPreferencesDialog: a view switcher for the pages, then the page, a
   column of preferences groups. Each group is a heading with an optional
   description above a boxed list of rows. On wide screens the switcher sits
   in the centre of the header bar, in place of the title; on phones it is
   a bar at the bottom of the dialog, as AdwViewSwitcherBar is. */
export default css`
  :host {
    display: contents;
    color: var(--text-color);
  }
  /* just wide enough for every page's tab in the header bar, between its
     buttons; the page itself stays a readable column. A window too narrow
     for that gets the tabs at the bottom, as phones do (AdwViewSwitcherBar):
     43rem and the dialog's 1rem margins make the 720px below. */
  dialog {
    --dialog-width: 43rem;
    --dialog-height: 46rem;
    /* the tabs need the width, whatever a skin has for dialogs */
    --dialog-max-width: 100%;
    --dialog-margin: 1rem;
  }
  .switcher {
    display: flex;
    gap: 0.25rem;
  }
  [role='tab'] {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    min-height: 2.25rem;
    padding: 0 0.75rem;
    border: 0;
    border-radius: var(--dialog-tab-radius);
    background: none;
    color: inherit;
    font: inherit;
    font-weight: var(--control-weight);
    cursor: pointer;
    transition: var(--colour-transition);
    &:hover {
      background-color: var(--hover-bg);
    }
    &:active {
      background-color: var(--active-bg);
    }
    &[aria-selected='true'] {
      background-color: var(--dialog-tab-selected-bg);
      background-image: linear-gradient(
        var(--dialog-tab-line),
        var(--dialog-tab-line)
      );
      background-repeat: no-repeat;
      background-position: var(--dialog-tab-line-position);
      background-size: var(--dialog-tab-line-size);
      color: var(--dialog-tab-selected-color);
    }
    &:focus-visible {
      ${focusRingInside}
    }
    @media (forced-colors: active) {
      &[aria-selected='true'] {
        outline: 2px solid Highlight;
        outline-offset: -2px;
      }
    }
  }
  .tab-icon {
    display: grid;
    svg {
      width: 1rem;
      height: 1rem;
    }
  }
  /* A sub-page is open: its part of the page has the subpage attribute.
     The tabs and the rest of the page make way; the header shows its title
     and a back button instead (PreferencesDialog). */
  dialog:has(.preferences-page > [subpage]) .switcher,
  .preferences-page:has(> [subpage]) > :not([subpage]) {
    display: none;
  }
  .subpage-title {
    display: grid;
    min-width: 0;
    .subtitle {
      overflow: hidden;
      font-size: 0.8125rem;
      font-weight: 400;
      text-overflow: ellipsis;
      white-space: nowrap;
      opacity: var(--dim-opacity);
    }
  }
  /* a row that opens a sub-page: AdwActionRow, activatable */
  button.row {
    width: 100%;
    border: 0;
    border-radius: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
    &:hover {
      background-color: var(--hover-bg);
    }
    &:active {
      background-color: var(--active-bg);
    }
    svg {
      width: 16px;
      height: 16px;
      opacity: var(--dim-opacity);
    }
  }
  @media (min-width: 720px) {
    .dialog-title:not(.subpage-title) {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .switcher {
      position: absolute;
      top: 0.375rem;
      inset-inline: 3rem;
      justify-content: center;
    }
  }
  /* A skin can have the preferences as its system has them (--preferences):
     the tabs below the title, at the start or in the centre with their icon
     above the label, a list along the side, a drawer at the end of the
     window, or a page that fills the window. */
  @media (min-width: 720px) {
    @container not style(--preferences: tabs) {
      .dialog-title:not(.subpage-title) {
        position: static;
        width: auto;
        height: auto;
        clip-path: none;
      }
      .switcher {
        position: static;
        flex: none;
        padding: 0 1.5rem 0.375rem;
        border-block-end: 1px solid var(--border-colour);
      }
    }
    @container style(--preferences: tabs-start) or style(--preferences: page) {
      .switcher {
        justify-content: flex-start;
      }
    }
    @container style(--preferences: tabs-stacked) or style(--preferences: drawer) {
      [role='tab'] {
        flex-direction: column;
        gap: 0.125rem;
        min-width: 4.5rem;
        min-height: 3.25rem;
        padding: 0.25rem 0.5rem;
        font-size: 0.8125rem;
      }
      .tab-icon svg {
        width: 1.375rem;
        height: 1.375rem;
      }
    }
    @container style(--preferences: sidebar) {
      dialog {
        --dialog-width: 56.25rem;
        display: grid;
        grid-template: auto auto minmax(0, 1fr) / 14rem minmax(0, 1fr);
        &:not([open]) {
          display: none;
        }
        > * {
          grid-column: 2;
        }
        /* the list stays beside a sub-page */
        > .switcher,
        &:has(.preferences-page > [subpage]) > .switcher {
          grid-area: 1 / 1 / -1 / 2;
          display: flex;
          flex-direction: column;
          justify-content: flex-start;
          gap: 2px;
          padding: 0.5rem 0.375rem;
          overflow-y: auto;
          scrollbar-width: var(--scrollbar-width);
          border-block-end: 0;
          border-inline-end: 1px solid var(--sidebar-shade);
          background: var(--sidebar-bg);
        }
        > .dialog-content {
          grid-row: 3;
        }
      }
      [role='tab'] {
        flex: none;
        justify-content: flex-start;
        gap: 0.75rem;
        min-height: var(--list-row-height);
        border-radius: var(--radius-small);
        &[aria-selected='true'] {
          background-color: var(--selected-bg);
          background-image: linear-gradient(
            var(--selected-line),
            var(--selected-line)
          );
          background-position: left;
          background-size: 3px 16px;
          color: var(--selected-color);
          &:dir(rtl) {
            background-position: right;
          }
        }
      }
    }
    @container style(--preferences: drawer) {
      dialog {
        --dialog-width: 30rem;
        --dialog-height: calc(100dvh - var(--headerbar-height) - 1rem);
        max-height: none;
        margin-block: calc(var(--headerbar-height) + 0.5rem) 0.5rem;
        margin-inline: auto 0.5rem;
        opacity: 1;
        scale: 1;
        translate: calc(100% + 0.5rem) 0;
        transition:
          translate var(--motion-dialog) var(--edge-easing),
          overlay var(--motion-dialog) allow-discrete,
          display var(--motion-dialog) allow-discrete;
        &:dir(rtl) {
          translate: calc(-100% - 0.5rem) 0;
        }
        &[open] {
          translate: 0 0;
          @starting-style {
            opacity: 1;
            scale: 1;
            translate: calc(100% + 0.5rem) 0;
          }
          &:dir(rtl) {
            @starting-style {
              translate: calc(-100% - 0.5rem) 0;
            }
          }
        }
        /* the page stays in sight beside it */
        &::backdrop {
          background: none;
          backdrop-filter: none;
        }
        @media (prefers-reduced-motion: reduce) {
          transition: none;
        }
      }
      .switcher {
        justify-content: space-between;
        padding-inline: 0.75rem;
      }
    }
    @container style(--preferences: page) {
      dialog {
        --dialog-width: 100%;
        --dialog-margin: 0px;
        --dialog-height: 100dvh;
        max-height: none;
        border-radius: 0;
      }
      /* the title above the column with the page, and large */
      .dialog-header {
        padding-block-start: 1rem;
        padding-inline-start: max(0.375rem, calc(50% - 19rem));
      }
      .dialog-title {
        font-size: 1.5rem;
        font-weight: var(--title-weight);
      }
      .switcher {
        box-sizing: border-box;
        width: 100%;
        max-width: 40rem;
        margin-inline: auto;
      }
    }
  }
  @media (max-width: 719.98px) {
    .switcher {
      order: 1;
      padding: 0.25rem 0.375rem calc(0.25rem + env(safe-area-inset-bottom, 0px));
      border-top: 1px solid var(--border-colour);
      background: var(--headerbar-bg);
      color: var(--headerbar-color);
    }
    [role='tab'] {
      /* a longer label takes more of the width */
      flex: 1 1 auto;
      flex-direction: column;
      gap: 0.125rem;
      min-width: 0;
      min-height: 3rem;
      padding: 0.25rem 0.125rem;
      font-size: 0.75rem;
    }
    .tab-icon svg {
      width: 1.125rem;
      height: 1.125rem;
    }
    .tab-label {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }
  /* A skin can start with a list of the pages there; the chosen one then
     takes its place, with a back button (PreferencesDialog). */
  .this-page,
  .to-list {
    display: none;
  }
  @media (max-width: 719.98px) {
    @container style(--preferences-narrow: list) {
      dialog {
        --starts-with-list: 1;
        &[data-picked] {
          .switcher,
          .all-pages {
            display: none;
          }
          .this-page {
            display: inline;
          }
          .to-list {
            display: flex;
          }
          /* the back button has the start: the close button is at the end */
          .dialog-header:has(.to-list) .end {
            grid-area: 1 / 3;
            justify-self: end;
          }
        }
        &:not([data-picked]) .dialog-content {
          display: none;
        }
      }
      .switcher {
        flex: 1 1 auto;
        flex-direction: column;
        order: 0;
        gap: 0;
        padding: 0.5rem;
        overflow-y: auto;
        scrollbar-width: var(--scrollbar-width);
        border: 0;
        background: none;
        color: inherit;
      }
      [role='tab'] {
        flex: none;
        flex-direction: row;
        justify-content: flex-start;
        gap: 1rem;
        min-height: 3.5rem;
        padding: 0 1rem;
        font-size: 1rem;
        font-weight: 400;
        border-radius: var(--radius-medium);
        &[aria-selected='true']:not(:hover, :active) {
          background: none;
          color: inherit;
        }
        &::after {
          content: '';
          width: 0.4375rem;
          height: 0.4375rem;
          margin-inline-start: auto;
          border-block-start: 2px solid;
          border-inline-end: 2px solid;
          rotate: 45deg;
          opacity: calc(var(--dim-opacity) * var(--preferences-arrows));
        }
        &:dir(rtl)::after {
          rotate: -45deg;
        }
      }
      .tab-icon svg {
        width: 1.25rem;
        height: 1.25rem;
      }
    }
  }
  .preferences-page {
    display: grid;
    align-content: start;
    gap: 1.5rem;
    box-sizing: border-box;
    width: 100%;
    max-width: 40rem;
    margin-inline: auto;
    padding: 0.75rem 0.75rem 2rem;
  }
  /* the chosen tab's page fades in */
  .preferences-page:not([hidden]) {
    animation: page-in var(--motion) linear;
  }
  .preferences-page[hidden] {
    display: none;
  }
  @keyframes page-in {
    from {
      opacity: 0;
    }
  }
  @media (min-width: 576px) {
    .preferences-page {
      padding: 0.75rem 1.5rem 2rem;
    }
  }
  .preferences-group {
    display: grid;
    gap: 0.75rem;
  }
  .group-header {
    display: grid;
    gap: 0.25rem;
    padding-inline: 0.125rem;
  }
  .group-title {
    margin: 0;
    font-size: 0.9375rem;
    font-weight: var(--strong-weight);
  }
  .group-description {
    margin: 0;
    font-size: 0.875rem;
    opacity: var(--dim-opacity);
  }
`;
