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

  /* AdwStatusPage: nothing chosen yet, or a playlist on its way */
  .status-page {
    display: grid;
    justify-items: center;
    align-content: center;
    gap: 0.75rem;
    min-height: calc(100dvh - var(--app-top, 50px) - 14rem);
    padding: 2rem 0.75rem;
    text-align: center;
  }
  .status-icon {
    display: grid;
    place-items: center;
    width: 128px;
    height: 128px;
    margin-bottom: 1.5rem;
    opacity: var(--dim-opacity);
    svg {
      width: 100%;
      height: 100%;
      margin: 0;
    }
    loading-indicator {
      width: 64px;
    }
  }
  .status-title {
    margin: 0;
    font-size: 1.75rem;
    font-weight: 800;
  }
  .status-description {
    margin: 0;
    max-width: 30rem;
    font-variant-numeric: tabular-nums;
  }
  /* AdwProgressBar, once the progress is known */
  .progress-bar {
    width: min(20rem, 100%);
    height: 6px;
    margin-top: 0.75rem;
    overflow: hidden;
    border-radius: 3px;
    background: rgb(from var(--text-color) r g b / 15%);
    div {
      height: 100%;
      border-radius: inherit;
      background: var(--primary);
      transition: width 0.2s linear;
    }
  }
`;
