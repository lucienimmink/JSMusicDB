import { css } from 'lit';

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
    border-radius: var(--radius-button);
    background: none;
    color: inherit;
    font: inherit;
    font-weight: var(--strong-weight);
    cursor: pointer;
    transition: var(--colour-transition);
    &:hover {
      background-color: var(--hover-bg);
    }
    &:active {
      background-color: var(--active-bg);
    }
    &[aria-selected='true'] {
      background-color: var(--tab-selected-bg);
      color: var(--tab-selected-color);
    }
    &:focus-visible {
      outline: 2px solid var(--focus-ring);
      outline-offset: -2px;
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
  @media (max-width: 719.98px) {
    .switcher {
      order: 1;
      padding: 0.25rem 0.375rem calc(0.25rem + env(safe-area-inset-bottom, 0px));
      border-top: 1px solid var(--border-colour);
      background: var(--headerbar-bg);
      color: var(--headerbar-color);
    }
    [role='tab'] {
      flex: 1 1 0;
      flex-direction: column;
      gap: 0.125rem;
      min-width: 0;
      min-height: 3rem;
      padding: 0.25rem;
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
