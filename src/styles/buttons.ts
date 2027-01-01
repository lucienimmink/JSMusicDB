import { css } from 'lit';
import { focusRing } from './focus-ring';

export default css`
  .btn {
    font-family: inherit;
    --btn-padding: 0.375rem;
    padding: var(--btn-padding) 0.75rem;
    font-size: 1rem;
    font-weight: var(--control-weight);
    line-height: 1.5;
    border-radius: var(--radius-button);
    cursor: pointer;
    text-align: center;
    vertical-align: middle;
    &:focus-visible {
      ${focusRing}
    }
    & + .btn {
      margin-inline-start: 0.75rem;
    }
    &.disabled,
    &[disabled] {
      pointer-events: none;
    }
  }
  .btn-small {
    --btn-padding: 0.25rem;
    padding-inline: 0.5rem;
    font-size: 0.875rem;
  }
  /* a label that opens a file chooser: as high as the buttons */
  label.btn {
    display: inline-block;
  }
  /* The capitals in the middle, whatever room the font leaves above and below
     them; the height is that of the line, as without it. Not for a button that
     is only an icon: that has no text to trim. */
  :is(.btn-primary, .btn-secondary, .btn-destructive):not(
    .icon-button,
    :has(> svg)
  ) {
    box-sizing: border-box;
    min-height: calc(1.5em + 2 * var(--btn-padding) + 2px);
    align-content: center;
    text-box: trim-both cap alphabetic;
  }
  .btn-primary {
    border: 1px solid transparent;
    background-color: var(--primary);
    color: var(--letter-color);
    &:hover {
      background-color: color-mix(in srgb, var(--primary), currentColor 10%);
    }
    &:active {
      background-color: color-mix(in srgb, var(--primary), black 20%);
    }
  }
  .btn-secondary {
    border: 1px solid var(--button-border);
    background-color: var(--button-bg);
    color: var(--text-color);
    &:hover {
      background-color: var(--button-hover-bg);
    }
    &:active {
      background-color: var(--button-active-bg);
    }
  }
  /* Adwaita's .destructive-action: unlink, clear, delete */
  .btn-destructive {
    border: 1px solid transparent;
    background-color: var(--error-bg);
    color: #fff;
    &:hover {
      background-color: color-mix(in srgb, var(--error-bg), currentColor 10%);
    }
    &:active {
      background-color: color-mix(in srgb, var(--error-bg), black 20%);
    }
  }
  /* In the look a skin has for it. With aria-disabled it can still be reached,
     so that it can say why it can't be used. */
  .btn:is(.disabled, [disabled], [aria-disabled='true']) {
    cursor: default;
    opacity: var(--button-disabled-opacity);
    &.btn-primary {
      border-color: var(--button-disabled-border, transparent);
      background-color: var(--button-disabled-bg, var(--primary));
      color: var(--button-disabled-color, var(--letter-color));
    }
    &.btn-secondary {
      border-color: var(--button-disabled-border, var(--button-border));
      background-color: var(--button-disabled-bg, var(--button-bg));
      color: var(--button-disabled-color, var(--text-color));
    }
    &.btn-destructive {
      border-color: var(--button-disabled-border, transparent);
      background-color: var(--button-disabled-bg, var(--error-bg));
      color: var(--button-disabled-color, #fff);
    }
    @media (forced-colors: active) {
      opacity: 1;
      border-color: GrayText;
      color: GrayText;
    }
  }
  .btn .icon {
    display: inline-block;
    /* its middle at that of the capitals next to it */
    vertical-align: calc((1cap - 1rem) / 2);
    svg {
      display: block;
      height: 1rem;
    }
  }
  /* Adwaita's .osd.circular button, over an image */
  .btn-close {
    position: absolute;
    top: 0.75rem;
    inset-inline-end: 0.75rem;
    box-sizing: border-box;
    width: 2.25rem;
    height: 2.25rem;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background-color: rgb(0 0 6 / 65%);
    color: #fff;
    display: flex;
    justify-content: center;
    align-items: center;
    cursor: pointer;
    transition: var(--colour-transition);
    svg {
      display: block;
      flex: none;
      width: 1rem;
      height: 1rem;
    }
    &:hover {
      background-color: rgb(0 0 6 / 75%);
    }
    &:active {
      background-color: rgb(0 0 6 / 85%);
    }
    &:focus-visible {
      ${focusRing}
    }
  }
`;
