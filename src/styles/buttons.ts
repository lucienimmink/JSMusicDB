import { css } from 'lit';

export default css`
  .btn {
    font-family: inherit;
    padding: 0.375rem 0.75rem;
    font-size: 1rem;
    font-weight: 700;
    line-height: 1.5;
    border-radius: var(--radius-small);
    cursor: pointer;
    text-align: center;
    vertical-align: middle;
    &:focus-visible {
      outline: 2px solid var(--focus-ring);
      outline-offset: 2px;
    }
    & + .btn {
      margin-left: 1rem;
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
    border: 1px solid transparent;
    background-color: var(--button-bg);
    color: var(--text-color);
    &:hover {
      background-color: var(--button-hover-bg);
    }
    &:active {
      background-color: var(--button-active-bg);
    }
  }
  /* neutral, with red text: unlink, clear, delete */
  .btn-destructive {
    border: 1px solid transparent;
    background-color: var(--button-bg);
    color: var(--error-color);
    &:hover {
      background-color: var(--button-hover-bg);
    }
    &:active {
      background-color: var(--button-active-bg);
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
  .btn-close {
    position: absolute;
    top: 0.5rem;
    right: 0.5rem;
    box-sizing: border-box;
    width: 3rem;
    height: 3rem;
    padding: 0;
    border-radius: 50%;
    background-color: var(--background2-seethrough);
    color: var(--primary);
    display: flex;
    justify-content: center;
    align-items: center;
    cursor: pointer;
    border: 0;
    outline: none;
    svg {
      display: block;
      flex: none;
      width: 2rem;
      height: 2rem;
    }
    &:hover {
      background-color: var(--background3);
    }
    &:focus-visible {
      outline: 2px solid var(--focus-ring);
      outline-offset: 2px;
    }
    &:active {
      background-color: var(--background2);
    }
  }
`;
