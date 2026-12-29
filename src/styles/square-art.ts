import { css } from 'lit';

/*
 * For the art that grows into other art, while it does (--art-grows, see
 * view-transitions.css): square in the pictures the browser takes of it.
 * Corners in a picture grow and shrink along with it; those of the pictures
 * themselves, which that file rounds, keep their size.
 */
export const squareArt = css`
  border-radius: 0 !important;
  overflow: visible !important;
  box-shadow: none !important;
`;
