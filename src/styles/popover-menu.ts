import { css } from 'lit';
import { focusRingInside } from './focus-ring';

/* GtkPopoverMenu: the popover of a PopoverMenu, in the top layer, anchored
   below its .menu-button: lined up with the button's end, or with its start
   where that does not fit, as for a button at the start of the header bar,
   and above it where there is no room below, as for a row at the bottom of
   a list. */
export default css`
  .menu-button {
    anchor-name: --menu-button;
  }
  [popover] {
    position: fixed;
    position-anchor: --menu-button;
    position-area: block-end span-inline-start;
    position-try-fallbacks:
      flip-inline,
      flip-block,
      flip-block flip-inline;
    inset: auto;
    margin: 6px 0 0;
    min-width: 12rem;
    padding: 6px;
    border: 0;
    border-radius: var(--radius-popover);
    background: var(--background3);
    color: var(--text-color);
    box-shadow: var(--popover-shadow);
    transform-origin: top;
    transition:
      var(--colour-transition),
      opacity var(--popover-motion) var(--fade-easing),
      translate var(--popover-motion) var(--open-easing),
      scale var(--popover-motion) var(--open-easing);
    @media (prefers-reduced-motion: reduce) {
      transition: var(--colour-transition);
    }
    /* how it opens; at once without --popover-motion */
    @starting-style {
      opacity: 0;
      translate: 0 var(--popover-shift);
      scale: var(--popover-scale);
    }
    &:focus {
      outline: none;
    }
  }
  [role^='menuitem'] {
    position: relative;
    display: flex;
    align-items: center;
    /* links as well as buttons: a link's padding is not inside its width */
    box-sizing: border-box;
    width: 100%;
    min-height: 34px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--radius-small);
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    text-decoration: none;
    cursor: pointer;
    &:hover {
      background: var(--menu-hover-bg);
      color: var(--menu-hover-color);
    }
    &:active {
      background: var(--menu-active-bg);
    }
    &:focus-visible {
      ${focusRingInside}
    }
    .accel,
    .update-badge {
      margin-inline-start: auto;
      padding-inline-start: 1.5rem;
    }
    .accel {
      opacity: var(--dim-opacity);
      font-size: 0.875rem;
    }
    .update-badge {
      position: static;
      padding: 0;
    }
  }
  /* an icon before an item's label */
  [role^='menuitem'] > .icon {
    display: flex;
    flex: 0 0 auto;
    margin-inline-end: 12px;
    svg,
    .plugin-icon {
      width: 16px;
      height: 16px;
    }
  }
  /* only where the system has them; the devices of Play on keep theirs */
  :is([role='menuitem'], [role='menuitemcheckbox']) > .icon {
    display: var(--menu-icons);
  }
  /* a choice with icons: a tick after the chosen one */
  [role^='menuitem'] > .tick {
    display: flex;
    margin-inline-start: auto;
    padding-inline-start: 1.5rem;
    visibility: hidden;
    svg {
      width: 16px;
    }
  }
  [aria-checked='true'] > .tick {
    visibility: visible;
  }
  /* a radio item: a dot before the chosen one */
  .check {
    flex: 0 0 auto;
    width: 6px;
    height: 6px;
    margin-inline-end: 10px;
    border-radius: 50%;
  }
  [aria-checked='true'] .check {
    background: currentColor;
  }
  /* GtkPopoverMenu: a section's label, dimmed and in bold, and a hairline
     between sections */
  .section-label {
    padding: 6px 12px 3px;
    font-size: 0.875rem;
    font-weight: var(--strong-weight);
    opacity: var(--dim-opacity);
  }
  [role='separator'] {
    height: 1px;
    margin: 6px 0;
    background: var(--border-colour);
  }
`;
