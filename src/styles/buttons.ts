import { css } from 'lit';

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
      outline: 2px solid var(--focus-ring);
      outline-offset: 2px;
    }
    & + .btn {
      margin-inline-start: 0.75rem;
    }
    &.disabled,
    &[disabled] {
      pointer-events: none;
      opacity: 0.5;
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
      outline: 2px solid var(--focus-ring);
      outline-offset: 2px;
    }
  }
`;
