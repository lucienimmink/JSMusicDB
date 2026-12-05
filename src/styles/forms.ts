import { css } from 'lit';

export default css`
  select,
  input[type='text'],
  input[type='password'],
  input[type='search'],
  input[type='url'],
  input[type='email'],
  input[type='number'],
  input[type='tel'],
  textarea {
    accent-color: var(--primary);
    font-family: inherit;
    width: 100%;
    box-sizing: border-box;
    padding: 0.375rem 0.75rem;
    font-size: 1rem;
    line-height: 1.5;
    color: var(--text-color);
    background-color: var(--button-bg);
    background-clip: padding-box;
    border: 1px solid transparent;
    border-radius: var(--radius-small);
    &::placeholder {
      color: var(--text-color);
      opacity: 0.75;
    }
    &:focus-visible {
      outline: 2px solid var(--focus-ring);
      outline-offset: -2px;
    }
    &:user-invalid {
      border-color: var(--error-color);
      outline-color: var(--error-color);
    }
  }
  select {
    /* opaque: the native option list doesn't show what's behind a
       see-through select, and would fall back to a white background */
    background-color: color-mix(
      in srgb,
      var(--text-color) 10%,
      var(--background)
    );

    option {
      background-color: var(--background3);
      color: var(--text-color);
    }
  }
  /* checkboxes and radios, drawn from the theme colours */
  input[type='checkbox'],
  input[type='radio'] {
    appearance: none;
    position: relative;
    box-sizing: border-box;
    width: 1.125rem;
    height: 1.125rem;
    margin: 0 0.625rem 0 0;
    border: 2px solid color-mix(in srgb, var(--text-color) 40%, transparent);
    border-radius: 25%;
    background-color: transparent;
    cursor: pointer;

    /* the check mark or dot, shown when checked */
    &::before {
      content: '';
      position: absolute;
      inset: 15%;
      background-color: var(--letter-color);
      transform: scale(0);
      transition: transform 0.15s ease-in-out;
    }
    &:checked {
      border-color: var(--primary);
      background-color: var(--primary);
      &::before {
        transform: scale(1);
      }
    }
    &:disabled {
      cursor: default;
      opacity: 0.5;
    }
  }
  input[type='checkbox']::before {
    clip-path: polygon(14% 44%, 0 65%, 50% 100%, 100% 16%, 80% 0%, 43% 62%);
  }
  input[type='radio'] {
    border-radius: 50%;
    &::before {
      inset: 25%;
      border-radius: 50%;
    }
  }
  /* forced colours: the system draws the controls */
  @media (forced-colors: active) {
    input[type='checkbox'],
    input[type='radio'] {
      appearance: auto;
      &::before {
        display: none;
      }
    }
  }
  /*
   * The slider, drawn from the theme colours too. In Chrome the filled part
   * is the thumb's border-image, stretched to the left and clipped by the
   * input; Firefox has ::-moz-range-progress for it.
   */
  input[type='range'] {
    --range-thumb: 1.25rem;
    --range-track: 4px;
    appearance: none;
    height: var(--range-thumb);
    margin-inline: 1em;
    overflow: hidden;
    background: transparent;
    color: var(--primary);
    cursor: pointer;

    &::-webkit-slider-runnable-track {
      height: var(--range-track);
      border-radius: 999px;
      background-color: var(--progress-background);
    }
    &::-webkit-slider-thumb {
      appearance: none;
      width: var(--range-thumb);
      height: var(--range-thumb);
      margin-top: calc((var(--range-track) - var(--range-thumb)) / 2);
      border-radius: 50%;
      color: var(--primary);
      background-color: var(--primary);
      border-image: linear-gradient(90deg, currentColor 50%, transparent 0) 0
        1 / calc(50% - var(--range-track) / 2) 100vw / 0 100vw;
    }
    &::-moz-range-track {
      height: var(--range-track);
      border-radius: 999px;
      background-color: var(--progress-background);
    }
    &::-moz-range-progress {
      height: var(--range-track);
      border-radius: 999px;
      background-color: var(--primary);
    }
    &::-moz-range-thumb {
      box-sizing: border-box;
      width: var(--range-thumb);
      height: var(--range-thumb);
      border: 0;
      border-radius: 50%;
      background-color: var(--primary);
    }

    + output {
      accent-color: var(--primary);
      background: var(--button-bg);
      border: 1px solid transparent;
      border-radius: var(--radius-small);
      color: var(--text-color);
      padding: 0.1em 0.5em;
      font-size: 1em;
      margin-inline-end: 1em;
      text-align: center;
    }
  }
  select:focus-visible,
  input[type='checkbox']:focus-visible,
  input[type='radio']:focus-visible,
  input[type='range']:focus-visible {
    outline: 2px solid var(--focus-ring);
    outline-offset: 2px;
  }
`;
