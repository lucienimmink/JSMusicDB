import { css } from 'lit';

/* The playlists page as an AdwNavigationSplitView: a sidebar listing the
   playlists next to the chosen one, a page with a title and its tracks in a
   boxed list. Artist radio and pasting a playlist are preferences groups.
   Phones get a combo row instead of the sidebar, above the page. */
export default css`
  :host {
    display: block;
    color: var(--text-color);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .split-view {
    display: grid;
    gap: 1.5rem;
    box-sizing: border-box;
    width: 100%;
    max-width: 75rem;
    margin-inline: auto;
    padding: 1.5rem 0.75rem 3rem;
  }
  .sidebar,
  .page {
    display: grid;
    align-content: start;
    gap: 1.5rem;
    min-width: 0;
  }
  .sidebar {
    gap: 0.75rem;
  }
  .sidebar-title,
  .page-title {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  /* the sidebar's rows */
  .navigation-list {
    app-link {
      display: block;
    }
    .row {
      width: 100%;
      min-height: 3.125rem;
    }
    app-link:hover .row {
      background-color: var(--hover-bg);
    }
    app-link:active .row {
      background-color: var(--active-bg);
    }
    .playing svg {
      width: 1rem;
      opacity: var(--dim-opacity);
    }
  }

  /* the chosen playlist: its title, a refresh button, then its tracks */
  .page-header {
    display: flex;
    align-items: center;
    gap: 1rem;
    min-height: 2.25rem;
  }
  .page-heading {
    flex: 1;
    display: grid;
    gap: 0.125rem;
    min-width: 0;
  }
  .page-subtitle {
    margin: 0;
    font-size: 0.875rem;
    opacity: var(--dim-opacity);
  }
  .btn-refresh {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    flex: none;
    .icon svg {
      width: 1rem;
      margin: 0;
    }
  }
  .track-list {
    margin-inline: 0;
  }

  /* artist radio and pasting a playlist */
  .preferences-group {
    display: grid;
    gap: 0.75rem;
  }
  /* the group is the page here: its title matches the sidebar's */
  .group-title {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 700;
  }
  .row select {
    max-width: 50%;
  }
  .paste-form {
    display: grid;
    gap: 0.75rem;
  }
  /* AdwEntryRow for a textarea, like the boxed list's for an input */
  .textarea-row {
    textarea {
      display: block;
      width: 100%;
      min-height: 10rem;
      box-sizing: border-box;
      margin: 0;
      padding: 1.75rem 0.875rem 0.625rem;
      border: 0;
      border-radius: 0;
      background: transparent;
      color: var(--text-color);
      font:
        0.875rem / 1.5 ui-monospace,
        monospace;
      resize: vertical;
      outline: none;
    }
    label {
      top: 1.75rem;
    }
    &:has(textarea:focus-visible) {
      outline: 2px solid var(--focus-ring);
      outline-offset: -2px;
    }
    textarea:focus + label,
    textarea:not(:placeholder-shown) + label {
      top: 0.5rem;
      translate: 0;
      font-size: 0.8125rem;
    }
    textarea:focus + label {
      color: var(--primary);
      opacity: 1;
    }
  }
  .actions {
    display: flex;
    justify-content: flex-end;
  }
  .alert {
    padding: 0.5rem 1rem;
    border-radius: var(--radius-large);
    background: rgb(from var(--error-bg) r g b / 15%);
    color: var(--error-color);
    pre {
      margin: 0.5rem 0;
      white-space: pre-wrap;
    }
  }

  loading-indicator {
    width: 180px;
    margin: 4rem auto 0;
  }

  /* wide: a flat sidebar with the chosen playlist highlighted */
  @media (min-width: 768px) {
    .split-view {
      grid-template-columns: 16rem minmax(0, 1fr);
      gap: 2rem;
      padding-inline: 1.5rem;
    }
    .sidebar {
      position: sticky;
      top: calc(49px + 1.5rem);
      align-self: start;
    }
    .navigation-list {
      display: grid;
      gap: 0.125rem;
      overflow: visible;
      border-radius: 0;
      background: transparent;
      box-shadow: none;
      > * + * {
        border-top: 0;
      }
      .row {
        min-height: 2.75rem;
        border-radius: var(--radius-medium);
      }
      app-link[current='page'] .row {
        background-color: var(--button-bg);
        font-weight: 700;
      }
    }
  }
  @media (min-width: 1024px) {
    .sidebar {
      top: calc(var(--app-top, 100px) + 1.5rem);
    }
  }
`;
