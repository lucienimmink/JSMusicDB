import { svg } from 'lit';

/** What the image shows until there is art: nothing, at no size. */
export const defaultPixel = `data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAANSURBVBhXY/j//z8DAAj8Av6IXwbgAAAAAElFTkSuQmCC`;

const placeholder = (shape: ReturnType<typeof svg>) =>
  svg`<g transform="translate(32 32) scale(0.5)">${shape}</g>`;

/*
 * The art shown when there is none: a CD case for an album, people for an
 * artist. Drawn inline, so its stroke follows the theme in CSS
 * (--default-art-color) without the element knowing the theme.
 */
export const albumPlaceholder = placeholder(
  svg`<rect x="14" y="18" width="100" height="92" rx="9" /><path d="M32 18v92" /><circle cx="73" cy="64" r="31" /><circle cx="73" cy="64" r="8" />`,
);
export const artistPlaceholder = placeholder(
  svg`<circle cx="48" cy="43" r="15" /><circle cx="88" cy="47" r="12" /><path d="M16 105a32 32 0 0 1 64 0m-1-24a25 25 0 0 1 41 19" />`,
);
