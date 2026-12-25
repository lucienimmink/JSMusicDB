import { css } from 'lit';

/* AdwViewSwitcher in the header bar: flat tabs, icon and label side by side,
   the current one with the neutral selected look. With [bar] it is
   AdwViewSwitcherBar at the bottom of a phone's screen: the tabs share its
   width, icon above label, in the header bar's colour with the shade line
   on top. */
export default css`
  :host {
    display: block;
    min-width: 0;
  }
  ul {
    display: flex;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    min-width: 0;
  }
  /* Browse replaces Artists and Albums while it is on, where it fits */
  li.browse {
    display: none;
  }
  @media (min-width: 1024px) {
    :host([columns]:not([bar])) {
      li.browse {
        display: block;
      }
      li.browsable {
        display: none;
      }
    }
  }
  a {
    /* in an installed app the header bar drags the window: the tabs are
       not part of that, the space between them is */
    app-region: no-drag;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 36px;
    box-sizing: border-box;
    padding: 0 12px;
    border-radius: var(--radius-button);
    color: var(--text-color);
    font-weight: 700;
    text-decoration: none;
    white-space: nowrap;
    -webkit-tap-highlight-color: transparent;
    transition: var(--colour-transition);
    &:hover {
      background: var(--hover-bg);
    }
    &:active,
    &[aria-current] {
      background: var(--active-bg);
    }
    &:focus-visible {
      outline: 2px solid var(--focus-ring);
      outline-offset: -2px;
    }
    @media (forced-colors: active) {
      &[aria-current] {
        outline: 2px solid Highlight;
        outline-offset: -2px;
      }
    }
  }
  .icon {
    display: grid;
    svg {
      width: 16px;
      height: 16px;
    }
  }

  /* a narrow header bar: icon above label, as AdwViewSwitcher's narrow
     policy */
  @media (max-width: 767.98px) {
    :host(:not([bar])) a {
      flex-direction: column;
      gap: 0;
      height: 44px;
      padding: 0 10px;
      font-size: 0.6875rem;
    }
  }

  :host([bar]) {
    padding: 4px 6px calc(4px + env(safe-area-inset-bottom, 0px));
    border-top: 1px solid var(--headerbar-shade);
    background: var(--headerbar-bg);
    transition: var(--colour-transition);
    ul {
      gap: 4px;
    }
    li {
      flex: 1 1 0;
    }
    a {
      flex-direction: column;
      gap: 2px;
      height: 48px;
      padding: 0 4px;
      font-size: 0.75rem;
    }
    .icon svg {
      width: 18px;
      height: 18px;
    }
    .label {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  }
`;
