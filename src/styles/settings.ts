import { css } from 'lit';

/*
 * Each setting is one row: its text on one line, its control(s) after it.
 * Text fields fill the rest of the row and wrap below the text when the row
 * gets too narrow.
 */
export default css`
  p {
    margin: 0.5rem 1rem 0.75rem;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 0.75rem;

    &.radio-group {
      flex-direction: column;
      align-items: flex-start;
    }
  }
  label {
    display: flex;
    flex-wrap: wrap;
    flex: 1 1 auto;
    align-items: center;
    gap: 0.5rem 0.75rem;
    cursor: pointer;
  }
  .radio-group label,
  label:has(> input[type='checkbox']) {
    flex: 0 1 auto;
    flex-wrap: nowrap;
  }
  input,
  output,
  select,
  textarea {
    accent-color: var(--primary);
    color: var(--text-color);
  }
  input[type='checkbox'],
  input[type='radio'] {
    flex: 0 0 auto;
    width: 1.5rem;
    height: 1.5rem;
    margin: 0;
  }
  input[type='password'],
  input[type='url'] {
    flex: 1 1 16rem;
    width: auto;
    min-width: 0;
  }
  /* a short number: stays after its label, which wraps its own text instead */
  label:has(> input[type='number']) {
    flex-wrap: nowrap;
  }
  input[type='number'] {
    flex: 0 0 8rem;
    width: auto;
  }
  input[type='range'] {
    flex: 1 1 8rem;
    margin: 0;

    + output {
      flex: 0 0 auto;
      min-width: 2ch;
      margin: 0;
      font-variant-numeric: tabular-nums;
    }
  }
  /* md and up: compact controls instead of filling the row */
  @media (min-width: 576px) {
    label:has(> input[type='range']),
    label:has(> input[type='number']) {
      flex-grow: 0;
    }
    /* the slider and its value stay after the label text */
    label:has(> input[type='range']) {
      flex-wrap: nowrap;
    }
    input[type='range'] {
      flex: 0 1 12rem;
    }
    input[type='password'] {
      flex: 0 1 20rem;
    }
  }
  select {
    padding: 0.3rem 0.5rem;
    margin: 0;
  }
  table {
    margin: 0.25rem 1rem 1rem;
    width: calc(100% - 2rem);
    td {
      padding-bottom: 0.75rem;
      vertical-align: top;
      &.muted {
        padding-bottom: 0;
      }
    }
  }
`;
