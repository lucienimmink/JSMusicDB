import { css } from 'lit';
import { focusRingInside } from './focus-ring';

/* AdwViewSwitcher in the header bar: flat tabs, icon and label side by side,
   the current one with the neutral selected look. With [bar] it is
   AdwViewSwitcherBar at the bottom of a phone's screen: the tabs share its
   width, icon above label, in the header bar's colour with the shade line
   on top. */
export default css`
  :host {
    display: block;
    min-width: 0;
    color: var(--headerbar-color);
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
    color: inherit;
    font-weight: var(--control-weight);
    text-decoration: none;
    white-space: nowrap;
    -webkit-tap-highlight-color: transparent;
    transition: var(--colour-transition);
    &:hover {
      background: var(--hover-bg);
    }
    &:active {
      background: var(--active-bg);
    }
    &[aria-current] {
      background-color: var(--tab-selected-bg);
      background-image: linear-gradient(
        var(--tab-selected-line),
        var(--tab-selected-line)
      );
      background-repeat: no-repeat;
      background-position: bottom;
      background-size: 16px 3px;
      color: var(--tab-selected-color);
    }
    &:focus-visible {
      ${focusRingInside}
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
      /* less in a skin's lower header bar */
      height: min(44px, var(--headerbar-height) - 3px);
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

  /* The same bar on a wide window, with a skin that has the views along the
     side (--navigation): a list of rows, or a rail of icons over labels. */
  @media (min-width: 1024px) {
    @container style(--navigation: sidebar) or style(--navigation: rail) {
      :host([bar]) {
        padding: 0.5rem 0.375rem;
        overflow-y: auto;
        scrollbar-width: var(--scrollbar-width);
        border-top: 0;
        border-inline-end: 1px solid var(--sidebar-shade);
        background: var(--sidebar-bg);
        color: var(--text-color);
        ul {
          flex-direction: column;
        }
        li {
          flex: none;
        }
        a {
          height: 56px;
        }
      }
      :host([bar][columns]) {
        li.browse {
          display: block;
        }
        li.browsable {
          display: none;
        }
      }
    }
    @container style(--navigation: sidebar) {
      :host([bar]) {
        ul {
          gap: 2px;
        }
        a {
          flex-direction: row;
          justify-content: flex-start;
          gap: 0.75rem;
          height: auto;
          min-height: var(--list-row-height);
          padding-inline: 0.75rem;
          border-radius: var(--radius-small);
          font-size: 1rem;
          &[aria-current] {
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
    }
  }
`;
