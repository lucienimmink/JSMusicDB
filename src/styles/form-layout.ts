import { css } from 'lit';
import { focusRingInside } from './focus-ring';

/* How a skin lays out a form: the rows of a group in Preferences, and its
   text fields, on a wide window and on a narrow one. Without a skin it is a
   card of rows, with the label inside a text field (boxed-list.ts). */

/* no card: the rows are on the page itself */
const plain = css`
  .preferences-group > .boxed-list:not(:has(> button.row)) {
    overflow: visible;
    border-radius: 0;
    background: none;
    box-shadow: none;
    > * + * {
      border-top: 0;
    }
    > .row {
      min-height: 2.5rem;
      padding: 0.25rem 0.875rem;
      border-radius: var(--radius-small);
    }
    > .entry-row {
      border-radius: var(--radius-small);
      &:hover {
        background: none;
      }
    }
  }
`;

/* and with the titles at the end of the first column, the controls in the
   second */
const columns = css`
  ${plain}
  .preferences-group > .boxed-list:not(:has(> button.row)) {
    > .row {
      gap: 0.75rem;
      > .row-text:first-child {
        flex: 0 0 45%;
        text-align: end;
      }
    }
    > .entry-row label[for] {
      flex: 0 0 calc(45% - 0.125rem);
      text-align: end;
    }
  }
`;

/* a card for each row, with a gap; the ends of a group can be rounder */
const split = css`
  .boxed-list:is(.preferences-group > *, form *) {
    display: grid;
    gap: var(--form-gap);
    overflow: visible;
    border-radius: 0;
    background: none;
    box-shadow: none;
    > * {
      overflow: hidden;
      border-radius: var(--form-row-radius);
      background-color: var(--background3);
      box-shadow: var(--card-shadow);
    }
    > * + * {
      border-top: 0;
    }
    > :first-child {
      border-start-start-radius: var(--form-end-radius);
      border-start-end-radius: var(--form-end-radius);
    }
    > :last-child {
      border-end-start-radius: var(--form-end-radius);
      border-end-end-radius: var(--form-end-radius);
    }
    > :is(label, button).row:not(:has(:disabled), :disabled) {
      &:hover {
        background-image: linear-gradient(var(--hover-bg), var(--hover-bg));
      }
      &:active {
        background-image: linear-gradient(var(--active-bg), var(--active-bg));
      }
      &:is(:hover, :active) {
        background-color: var(--background3);
      }
    }
  }
`;

/* a text field with its label outside it */
const labelOutside = css`
  .entry-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.75rem;
    box-sizing: border-box;
    min-height: var(--row-height);
    padding: 0.5rem 0.75rem 0.5rem 0.875rem;
    &:has(:is(input, textarea):focus-visible) {
      outline: none;
      box-shadow: none;
    }
    :is(input[type], textarea)[id] {
      flex: 1 1 10rem;
      width: auto;
      min-width: 0;
      min-height: 0;
      padding: var(--field-padding);
      border: 1px solid var(--button-border);
      border-radius: var(--field-radius);
      background: var(--field-bg);
      box-shadow: var(--field-shadow);
      line-height: 1.5;
      &:focus-visible {
        ${focusRingInside}
      }
    }
    :is(input[type], textarea)[id] + label[for] {
      position: static;
      order: -1;
      translate: none;
      font-size: 1rem;
      opacity: 1;
    }
    .entry-hint[id] {
      flex: 1 0 100%;
      padding: 0;
    }
    /* the button that saves it comes after the field, not over it */
    :is(input[type], textarea)[id][name] {
      padding: var(--field-padding);
    }
    .apply[class] {
      position: static;
      translate: none;
    }
    :is(input[type], textarea)[id]:focus:not(:user-invalid) + label[for] {
      color: inherit;
    }
  }
`;
const labelAbove = css`
  ${labelOutside}
  .entry-row :is(input[type], textarea)[id] + label[for] {
    flex: 1 0 100%;
    text-align: start;
  }
`;

/* a switch as a check box, before its text */
const asCheckBox = css`
  .row > input[type='checkbox'][role='switch'] {
    order: -1;
    width: var(--check-size);
    height: var(--check-size);
    padding: 0;
    border: var(--check-border-width) solid var(--check-border);
    border-radius: var(--check-radius);
    background-color: var(--check-bg);
    box-shadow: none;
    &::before {
      width: auto;
      height: auto;
      position: absolute;
      inset: 15%;
      translate: none;
      scale: 0;
      border-radius: 0;
      background-color: var(--letter-color);
      box-shadow: none;
      clip-path: polygon(14% 44%, 0 65%, 50% 100%, 100% 16%, 80% 0%, 43% 62%);
    }
    &:checked {
      border-color: var(--primary);
      background-color: var(--primary);
      &::before {
        translate: none;
        scale: 1;
      }
    }
    &:dir(rtl):checked::before {
      translate: none;
    }
  }
`;
const checkBoxInColumns = css`
  .preferences-group
    > .boxed-list:not(:has(> button.row))
    > .row:has(> [role='switch']) {
    padding-inline-start: calc(45% + 0.875rem);
    > .row-text:first-child {
      flex: 1 1 auto;
      text-align: start;
    }
  }
`;

export default css`
  @media (min-width: 720px) {
    @container style(--form: plain) {
      ${plain}
    }
    @container style(--form: columns) {
      ${columns}
    }
    @container style(--form: split) {
      ${split}
    }
    @container style(--entry: beside) {
      ${labelOutside}
    }
    @container style(--entry: above) {
      ${labelAbove}
    }
    @container style(--toggle: check) {
      ${asCheckBox}
    }
    @container style(--toggle: check) and style(--form: columns) {
      ${checkBoxInColumns}
    }
  }
  @media (max-width: 719.98px) {
    @container style(--form-narrow: plain) {
      ${plain}
    }
    @container style(--form-narrow: split) {
      ${split}
    }
    @container style(--entry-narrow: beside) {
      ${labelOutside}
    }
    @container style(--entry-narrow: above) {
      ${labelAbove}
    }
    @container style(--toggle-narrow: check) {
      ${asCheckBox}
    }
  }

  /* A number with buttons: beside each other, or one above the other. Without
     a skin it has those of the browser. */
  .number {
    display: inline-flex;
    flex: none;
    align-items: stretch;
    .step {
      display: none;
    }
  }
  @container not style(--number-buttons: native) {
    .number input[type='number'] {
      appearance: textfield;
      &::-webkit-inner-spin-button {
        appearance: none;
      }
    }
  }
  @container style(--number-buttons: beside) or style(--number-buttons: stacked) {
    .number {
      box-sizing: border-box;
      border: 1px solid var(--button-border);
      border-radius: var(--field-radius);
      background: var(--field-bg);
      box-shadow: var(--field-shadow);
      overflow: hidden;
      &:has(input:focus-visible) {
        outline: var(--focus-width) solid var(--focus-ring);
        outline-offset: -1px;
      }
      input[type='number'] {
        width: 4rem;
        border: 0;
        border-radius: 0;
        background: none;
        box-shadow: none;
        outline: none;
      }
      .step {
        display: grid;
        place-items: center;
        padding: 0;
        border: 0;
        border-inline-start: 1px solid var(--border-colour);
        background: none;
        color: inherit;
        font: inherit;
        cursor: pointer;
        &:hover {
          background-color: var(--hover-bg);
        }
        &:active {
          background-color: var(--active-bg);
        }
      }
    }
    .number:has(:disabled) .step {
      pointer-events: none;
    }
  }
  @container style(--number-buttons: beside) {
    .number .step {
      width: 2.125rem;
      &::before {
        content: '+' / '';
        font-size: 1.25rem;
        line-height: 1;
      }
      &.down::before {
        content: '−' / '';
      }
    }
  }
  @container style(--number-buttons: stacked) {
    .number {
      display: inline-grid;
      grid-template: 1fr 1fr / auto 1.5rem;
      input {
        grid-area: 1 / 1 / 3 / 2;
      }
      .step {
        grid-area: 1 / 2;
        &::before {
          content: '';
          width: 0.3125rem;
          height: 0.3125rem;
          translate: 0 1px;
          border: solid;
          border-width: 1.5px 0 0 1.5px;
          rotate: 45deg;
        }
        &.down {
          grid-area: 2 / 2;
          &::before {
            translate: 0 -1px;
            rotate: 225deg;
          }
        }
      }
    }
  }
`;
