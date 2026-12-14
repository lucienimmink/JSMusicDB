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
  /* wide enough for every page's tab in the header bar, between its
     buttons; the page itself stays a readable column */
  dialog {
    --dialog-width: 48rem;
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
    border-radius: var(--radius-small);
    background: none;
    color: inherit;
    font: inherit;
    font-weight: 700;
    cursor: pointer;
    transition: var(--colour-transition);
    &:hover {
      background-color: var(--hover-bg);
    }
    &:active,
    &[aria-selected='true'] {
      background-color: var(--active-bg);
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
  @media (min-width: 576px) {
    .dialog-title {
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
  @media (max-width: 575.98px) {
    .switcher {
      order: 1;
      padding: 0.25rem 0.375rem calc(0.25rem + env(safe-area-inset-bottom, 0px));
      border-top: 1px solid var(--border-colour);
      background: var(--headerbar-bg);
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
    font-weight: 700;
  }
  .group-description {
    margin: 0;
    font-size: 0.875rem;
    opacity: var(--dim-opacity);
  }
  /* Settings that change nothing on this screen are hidden: the
     visualisation shows from 768px, the column browser from 1024px. */
  @media (max-width: 767.98px) {
    .now-playing-group {
      display: none;
    }
  }
  @media (max-width: 1023.98px) {
    .wide-only {
      display: none;
    }
  }
`;
