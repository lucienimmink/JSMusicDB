import { css } from 'lit';

/* An AdwNavigationSplitView of AdwPreferencesPages. The sidebar lists the
   pages and sits next to the chosen page on wide screens; narrow screens
   show either the list (/settings) or one page with a back button. A page is
   a column of preferences groups, each a heading with an optional
   description above a boxed list of rows. */
export default css`
  :host {
    display: block;
    color: var(--text-color);
  }
  .split-view {
    display: grid;
    gap: 1.5rem;
    width: 100%;
    max-width: 40rem;
    box-sizing: border-box;
    margin-inline: auto;
    padding: 1.5rem 0.75rem 3rem;
  }
  .sidebar,
  .preferences-page {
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
  }
  .page-header {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 2.25rem;
  }
  .back-button-content {
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    border-radius: 50%;
    transition: var(--colour-transition);
    svg {
      width: 1.25rem;
      height: 1.25rem;
    }
  }
  .back-button:hover .back-button-content {
    background-color: var(--hover-bg);
  }
  .back-button:active .back-button-content {
    background-color: var(--active-bg);
  }
  .navigation-list {
    list-style: none;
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
  }
  .row-icon,
  .row-chevron {
    flex: 0 0 auto;
    display: grid;
    svg {
      width: 1.125rem;
      height: 1.125rem;
    }
  }
  .row-chevron {
    opacity: var(--dim-opacity);
  }
  .row-chevron:dir(rtl),
  .back-button-content:dir(rtl) svg {
    scale: -1 1;
  }
  @media (max-width: 767.98px) {
    .split-view.has-page .sidebar,
    .split-view:not(.has-page) .preferences-page {
      display: none;
    }
  }
  /* wide: the split view's pane (split-view.ts) next to a page as wide as
     libadwaita clamps a preferences page */
  @media (min-width: 768px) {
    .split-view {
      --content-width: 40rem;
    }
    .back-button,
    .row-chevron {
      display: none;
    }
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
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
