import { css } from 'lit';
import { focusRing } from './focus-ring';

export default css`
  .btn {
    font-family: inherit;
    padding: 0.375rem 0.75rem;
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
  .btn-min-width {
    min-width: 10rem;
  }
  .btn-small {
    padding: 0.25rem 0.5rem;
    font-size: 0.875rem;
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
  .btn-transparent,
  .btn-link {
    color: var(--primary);
    padding: 0;
    border: 0;
    background-color: transparent;
  }
  .btn-transparent:hover {
    border: 0;
    color: var(--primary-hover);
  }
  .btn-link {
    text-decoration: none;
    &:hover,
    &:focus {
      text-decoration: underline;
    }
  }
  .btn-icon {
    width: 1.5rem;
  }
  .btn .icon {
    display: inline-block;
    vertical-align: inherit;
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
