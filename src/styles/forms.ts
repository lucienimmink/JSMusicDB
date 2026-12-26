import { css } from 'lit';
import { focusRing, focusRingInside } from './focus-ring';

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
    background-color: var(--field-bg);
    background-clip: padding-box;
    box-shadow: var(--field-shadow);
    border: 1px solid var(--button-border);
    border-radius: var(--radius-small);
    &::placeholder {
      color: var(--text-color);
      opacity: 0.75;
    }
    &:focus-visible {
      ${focusRingInside}
    }
    &:user-invalid {
      border-color: var(--error-color);
      outline-color: var(--error-color);
    }
  }
  select {
    background-color: color-mix(
      in srgb,
      var(--text-color) 10%,
      var(--background)
    );
    /* a menu, not a field */
    box-shadow: none;
    option {
      background-color: var(--background3);
      color: var(--text-color);
    }
  }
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
    &::before {
      content: '';
      position: absolute;
      inset: 15%;
      background-color: var(--letter-color);
      transform: scale(0);
      transition: transform var(--motion-fast) var(--fade-easing);
      @media (prefers-reduced-motion: reduce) {
        transition: none;
      }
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
  @media (forced-colors: active) {
    input[type='checkbox'],
    input[type='radio'] {
      appearance: auto;
      &::before {
        display: none;
      }
    }
  }
  input[type='range'] {
    /* room for the shadow of the handle */
    --range-height: calc(var(--slider-thumb-height) + 2 * var(--range-room));
    --range-room: min(var(--slider-inset), 4px);
    --range-to: 90deg;
    appearance: none;
    height: var(--range-height);
    margin-inline: 1em;
    background: transparent;
    color: var(--primary);
    cursor: pointer;
    &:dir(rtl) {
      --range-to: -90deg;
    }
    /* The handle draws the track, as its border image: the filled part before
       it and the rest after it, each from the gap on. The mask gives that
       track its round ends, and leaves the handle whole. */
    &::-webkit-slider-runnable-track {
      box-sizing: border-box;
      height: 100%;
      padding-inline: var(--slider-inset);
      mask:
        linear-gradient(#000 0 0) center / calc(100% - 2 * var(--slider-inset))
          100% no-repeat,
        linear-gradient(#000 0 0) center / calc(100% - var(--slider-track))
          var(--slider-track) no-repeat,
        radial-gradient(circle closest-side, #000 98%, transparent) left /
          var(--slider-track) var(--slider-track) no-repeat,
        radial-gradient(circle closest-side, #000 98%, transparent) right /
          var(--slider-track) var(--slider-track) no-repeat;
    }
    &::-webkit-slider-thumb {
      appearance: none;
      box-sizing: border-box;
      width: var(--slider-thumb-width);
      height: var(--slider-thumb-height);
      margin-top: var(--range-room);
      border-radius: var(--slider-thumb-radius);
      background: var(--slider-thumb);
      box-shadow: var(--slider-thumb-shadow);
      border-image: linear-gradient(
          var(--range-to),
          var(--slider-fill) 50%,
          var(--slider-track-color) 0
        )
        0 1 / calc(50% - var(--slider-track) / 2) 100vw / 0
        calc(100vw + var(--slider-gap));
    }
    &::-moz-range-track {
      height: var(--slider-track);
      border-radius: var(--radius-control);
      background-color: var(--slider-track-color);
    }
    &::-moz-range-progress {
      height: var(--slider-track);
      border-radius: var(--radius-control);
      background-color: var(--slider-fill);
    }
    &::-moz-range-thumb {
      box-sizing: border-box;
      width: var(--slider-thumb-width);
      height: var(--slider-thumb-height);
      border: 0;
      border-radius: var(--slider-thumb-radius);
      background: var(--slider-thumb);
      box-shadow: var(--slider-thumb-shadow);
    }
    @media (hover: hover) {
      &:hover {
        --slider-thumb: var(--slider-thumb-hover);
      }
    }
    &:active {
      --slider-thumb: var(--slider-thumb-active);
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
    ${focusRing}
  }
`;
