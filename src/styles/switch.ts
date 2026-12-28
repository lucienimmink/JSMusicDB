import { css } from 'lit';
import { focusRing } from './focus-ring';

/* GtkSwitch, on a checkbox: in a row (boxed-list.ts), or in a menu with the
   class switch. It also overrides the checkbox of the forms styles. */
export const switchStyles = css`
  input[type='checkbox']:is([role='switch'], .switch) {
    appearance: none;
    flex: 0 0 auto;
    box-sizing: border-box;
    width: var(--switch-width);
    height: var(--switch-height);
    margin: 0;
    padding: calc((var(--switch-height) - var(--switch-thumb-size)) / 2);
    border: 0;
    border-radius: var(--radius-control);
    background-color: var(--switch-track);
    box-shadow: inset 0 0 0 1px var(--switch-border);
    cursor: inherit;
    transition:
      background-color var(--motion-fast) var(--state-easing),
      box-shadow var(--motion-fast) var(--state-easing);
    &::before {
      content: '';
      position: static;
      display: block;
      transform: none;
      clip-path: none;
      width: var(--switch-thumb-size);
      height: var(--switch-thumb-size);
      scale: var(--switch-thumb-off-scale);
      border-radius: var(--radius-control);
      background-color: var(--switch-thumb);
      box-shadow: 0 2px 4px rgb(0 0 0 / 20%);
      transition:
        translate var(--motion-fast) var(--state-easing),
        scale var(--motion-fast) var(--state-easing),
        background-color var(--motion-fast) var(--state-easing);
    }
    &:checked {
      background-color: var(--primary);
      box-shadow: none;
      &::before {
        translate: calc(var(--switch-width) - var(--switch-height));
        scale: 1;
        background-color: var(--switch-thumb-on);
      }
    }
    &:dir(rtl):checked::before {
      translate: calc(var(--switch-height) - var(--switch-width));
    }
    &:focus-visible {
      ${focusRing}
    }
    @media (prefers-reduced-motion: reduce) {
      &,
      &::before {
        transition: none;
      }
    }
    @media (forced-colors: active) {
      appearance: auto;
      width: 1.25rem;
      height: 1.25rem;
      &::before {
        display: none;
      }
    }
  }
`;
