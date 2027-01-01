import { css } from 'lit';

/**
 * The playing art behind what is on a page, as seen through frosted glass.
 * `.backdrop` has the art, past the edges, where the blur would fade out.
 */
export const artBackdrop = css`
  .backdrop {
    position: absolute;
    inset: -45px;
    filter: var(--panel-info-filter);
  }
  /* The app's own look, and a skin that asks for it: only the colours of the
     art are left. In light a veil in the blurred layer, under the saturation,
     lifts dark art without turning it grey. */
  @container style(--soft-backdrop: 1) {
    .backdrop {
      --soft-blur: min(120px, 17vw);
      inset: calc(-2 * var(--soft-blur));
      filter: blur(var(--soft-blur)) saturate(var(--soft-saturation));
      &::after {
        content: '';
        position: absolute;
        inset: 0;
        background: light-dark(rgb(255 255 255 / 64%), transparent);
      }
    }
  }
`;

/**
 * What lies over that art. In dark the soft one is nearly black, as on the Cast
 * screen (site-src/cast/receiver.css): a grey one dulls.
 */
export const softVeil = css`
  background: linear-gradient(
    to top,
    light-dark(rgb(255 255 255 / 36%), rgb(0 0 6 / 60%)),
    light-dark(rgb(255 255 255 / 28%), rgb(0 0 6 / 45%))
  );
`;
