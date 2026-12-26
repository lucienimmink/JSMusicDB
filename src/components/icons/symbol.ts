import { html } from 'lit';
import { unsafeSVG } from 'lit/directives/unsafe-svg.js';

/**
 * An icon of the app, which a skin can replace by its system's own: with
 * `--icon-{name}: url("data:image/svg+xml,...")`, any SVG, in the colour given
 * here where it is opaque.
 *
 * The image is a mask over a fill of that colour. An address is no size or
 * opacity: where one is set, `background-size` falls back to `auto`, all of the
 * icon, and the opacities to those of the `<svg>`, 0, which hides the app's own
 * lines. Without one there is no mask and no fill.
 */
export const symbolIcon = (
  name: string,
  content: string,
  colour = 'currentColor',
) => {
  const image = `--icon-${name}`;
  return html`<svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    style=${`fill: none; fill-opacity: 0; stroke-opacity: 0; background: linear-gradient(${colour} 0 0) no-repeat; background-size: var(${image}, 0 0); mask: var(${image}, none) center / var(--icon-size) no-repeat`}
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <g
      style=${`fill-opacity: var(${image}, 1); stroke-opacity: var(${image}, 1)`}
    >
      ${unsafeSVG(content)}
    </g>
  </svg>`;
};
