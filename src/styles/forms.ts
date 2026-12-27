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
    padding: var(--field-padding);
    font-size: 1rem;
    line-height: 1.5;
    color: var(--text-color);
    background-color: var(--field-bg);
    background-clip: padding-box;
    box-shadow: var(--field-shadow);
    border: 1px solid var(--button-border);
    border-radius: var(--field-radius);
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
  @container style(--field-focus: line) {
    input:is(
      [type='text'],
      [type='password'],
      [type='search'],
      [type='url'],
      [type='email'],
      [type='number'],
      [type='tel']
    ),
    textarea {
      &:focus-visible {
        /* high contrast has no shadows: the outline shows there */
        outline-color: transparent;
        box-shadow: inset 0 -2px var(--primary);
      }
    }
  }
  /* The menu in the look of the skin, where the browser can. By touch only the
     field itself: the menu stays that of the device. */
  @supports (appearance: base-select) {
    @container style(--select-menu: menu) {
      select {
        appearance: base-select;
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
        white-space: nowrap;
        &::picker-icon {
          content: '';
          flex: none;
          width: 1rem;
          height: 1rem;
          margin-inline-start: auto;
          background: currentColor;
          mask: var(--icon-select) center / contain no-repeat;
        }
      }
      @media not (pointer: coarse) {
        ::picker(select) {
          appearance: base-select;
          box-sizing: border-box;
          max-height: min(24rem, 60dvh);
          margin-block: 4px;
          padding: 0.375rem;
          border: 0;
          border-radius: var(--radius-popover);
          background: var(--background3);
          color: var(--text-color);
          box-shadow: var(--popover-shadow);
        }
        optgroup {
          font-weight: var(--strong-weight);
        }
        option {
          box-sizing: border-box;
          align-items: center;
          gap: 0.5rem;
          min-height: var(--list-row-height);
          padding: 0.25rem 0.625rem;
          border-radius: var(--radius-small);
          outline: none;
          background: none;
          font-weight: 400;
          &:checked {
            background: linear-gradient(
                var(--select-checked-line),
                var(--select-checked-line)
              )
              left 4px center / 3px 1rem no-repeat var(--select-checked-bg);
            &:dir(rtl) {
              background-position: right 4px center;
            }
          }
          &:is(:hover, :focus-visible):not(:disabled) {
            background-color: var(--menu-hover-bg);
            color: var(--menu-hover-color);
          }
          &:active:not(:disabled) {
            background-color: var(--menu-active-bg);
          }
          &:focus-visible {
            ${focusRingInside}
          }
          &::checkmark {
            order: 1;
            margin-inline-start: auto;
          }
        }
        @container style(--select-check: start) {
          option::checkmark {
            order: -1;
            margin-inline-start: 0;
          }
        }
        @container style(--select-check: none) {
          option::checkmark {
            display: none;
          }
        }
      }
    }
  }
  input[type='checkbox'],
  input[type='radio'] {
    appearance: none;
    position: relative;
    box-sizing: border-box;
    width: var(--check-size);
    height: var(--check-size);
    margin: 0 0.625rem 0 0;
    border: var(--check-border-width) solid var(--check-border);
    border-radius: var(--check-radius);
    background-color: var(--check-bg);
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
      opacity: var(--disabled-opacity);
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
