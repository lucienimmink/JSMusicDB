import { css, unsafeCSS } from 'lit';

interface FlatButtonOptions {
  /** Round, as in a row or a dialog's header bar; else a rounded square. */
  round?: boolean;
  /** 2.25rem where it grows with the text, as in a row or a dialog. */
  size?: string;
}

/* GTK's flat button with an icon: no frame, a tint on hover and while it is
   pressed or its popover is open. `selector` names the buttons it styles;
   each keeps the size of its icon. */
export const flatButton = (
  selector: string,
  { round = false, size = '36px' }: FlatButtonOptions = {},
) => css`
  ${unsafeCSS(selector)} {
    position: relative;
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: ${unsafeCSS(size)};
    height: ${unsafeCSS(size)};
    padding: 0;
    border: 0;
    border-radius: ${round ? css`var(--radius-icon-button)` : css`var(--radius-button)`};
    background: none;
    color: inherit;
    font-family: inherit;
    cursor: pointer;
    transition: var(--colour-transition);
    &:hover {
      background-color: var(--hover-bg);
    }
    &:active,
    &.pressed,
    &:has(+ :popover-open) {
      background-color: var(--active-bg);
    }
    &:focus-visible {
      outline: 2px solid var(--focus-ring);
      outline-offset: 2px;
    }
  }
`;
