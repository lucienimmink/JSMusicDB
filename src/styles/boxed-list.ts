import { css } from 'lit';
import { focusRing, focusRingInside } from './focus-ring';
import formLayout from './form-layout';

/* libadwaita boxed lists: a card of rows separated by hairlines.
   - .entry-row: AdwEntryRow, the title sits inside the row and moves up once
     the field has focus or a value (the input needs placeholder=" ").
   - .row: AdwActionRow, a title with an optional subtitle and a suffix
     control. As a <label> around a switch, select or number input it is an
     activatable AdwSwitchRow, AdwComboRow or AdwSpinRow.
   - .property: a read-only row whose value sits next to its title. */
export default css`
  .boxed-list {
    margin: 0;
    padding: 0;
    overflow: hidden;
    border-radius: var(--radius-large);
    background: var(--background3);
    box-shadow: var(--card-shadow);
    text-align: start;
    transition: var(--colour-transition);
    > * + * {
      border-top: 1px solid var(--border-colour);
    }
    > :first-child {
      border-start-start-radius: var(--radius-large);
      border-start-end-radius: var(--radius-large);
    }
    > :last-child {
      border-end-start-radius: var(--radius-large);
      border-end-end-radius: var(--radius-large);
    }
  }

  .row {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    min-height: var(--row-height);
    box-sizing: border-box;
    padding: 0.5rem 0.75rem 0.5rem 0.875rem;
    transition: var(--colour-transition);
    &:is(label) {
      cursor: pointer;
      &:hover {
        background-color: var(--hover-bg);
      }
      &:active {
        background-color: var(--active-bg);
      }
      /* a disabled control, not a disabled placeholder option */
      &:has(:is(input, select, textarea, button):disabled) {
        cursor: default;
        opacity: var(--disabled-opacity);
        &:hover,
        &:active {
          background-color: transparent;
        }
      }
    }
  }
  .row-text {
    flex: 1 1 auto;
    min-width: 0;
    display: grid;
    gap: 0.125rem;
  }
  .row-title {
    margin: 0;
    font-weight: inherit;
    overflow-wrap: anywhere;
  }
  .row-subtitle {
    margin: 0;
    font-size: 0.875rem;
    opacity: var(--dim-opacity);
    overflow-wrap: anywhere;
  }
  .row-suffix {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    .btn + .btn {
      margin-left: 0;
    }
  }
  .property .row-title {
    flex: 1 0 auto;
  }
  .property .row-subtitle {
    flex: 0 1 auto;
    font-size: inherit;
    text-align: end;
    font-variant-numeric: tabular-nums;
    user-select: text;
  }

  /* AdwSwitchRow, also overrides the checkbox from the forms styles */
  input[type='checkbox'][role='switch'] {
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

  /* AdwComboRow */
  .row select {
    width: auto;
    margin: 0;
    min-width: var(--select-min-width);
    padding: 0.375rem 0.5rem;
    border: 0;
    border-radius: var(--field-radius);
    background-color: var(--select-bg);
    box-shadow: var(--select-shadow);
    color: var(--text-color);
    font: inherit;
    cursor: inherit;
    &:hover {
      background-image: linear-gradient(var(--hover-bg), var(--hover-bg));
    }
    &:focus-visible {
      outline: var(--focus-width) solid var(--focus-ring);
      outline-offset: 0;
    }
  }

  /* AdwSpinRow */
  .row input[type='number'] {
    width: 5.5rem;
    text-align: end;
    font-variant-numeric: tabular-nums;
  }

  /* AdwEntryRow */
  .entry-row {
    position: relative;
    display: block;
    cursor: text;
    transition: var(--colour-transition);
    &:hover {
      background-color: var(--hover-bg);
    }
    &:has(input:focus-visible) {
      ${focusRingInside}
    }
    input[type] {
      display: block;
      width: 100%;
      min-height: 3.625rem;
      box-sizing: border-box;
      padding: 1.5rem 0.875rem 0.375rem;
      border: 0;
      border-radius: 0;
      background: transparent;
      color: var(--text-color);
      font: inherit;
      outline: none;
    }
    label {
      position: absolute;
      inset-inline-start: 0.875rem;
      top: 50%;
      translate: 0 -50%;
      font-size: 1rem;
      opacity: var(--dim-opacity);
      pointer-events: none;
      transition:
        top var(--motion-fast) var(--state-easing),
        translate var(--motion-fast) var(--state-easing),
        font-size var(--motion-fast) var(--state-easing),
        var(--colour-transition);
    }
    input:focus + label,
    input:not(:placeholder-shown) + label {
      top: 0.5rem;
      translate: 0;
      font-size: 0.8125rem;
    }
    input:focus + label {
      color: var(--primary);
      opacity: 1;
    }
    input:user-invalid + label {
      color: var(--error-color);
      opacity: 1;
    }
    &:has(input:user-invalid) {
      outline-color: var(--error-color);
    }
    @media (prefers-reduced-motion: reduce) {
      label {
        transition: var(--colour-transition);
      }
    }
  }
  ${formLayout}
`;
