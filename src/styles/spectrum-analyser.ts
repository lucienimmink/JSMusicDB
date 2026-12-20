import { css } from 'lit';

export default css`
  :host {
    display: block;
    /* the colour of the bars */
    color: var(--primary);
    transition: color 1ms;
  }
  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
  /* LEDs, coloured by their height: whole bars are drawn, up to a multiple of
     --led-size + --led-gap (in px), and the mask cuts them up */
  :host([look='led']) canvas {
    --led-low: lime;
    --led-mid: yellow;
    --led-high: red;
    --led-unlit: rgb(127 127 127 / 0.13);
    --led-size: 8px;
    --led-gap: 4px;
    --band: calc(100% / var(--bands, 40));
    --bar: calc(var(--band) * var(--bar-width, 1));
    background: repeating-linear-gradient(
      to right,
      var(--led-unlit) 0 var(--bar),
      transparent var(--bar) var(--band)
    );
    mask: repeating-linear-gradient(
      to top,
      black 0 var(--led-size),
      transparent var(--led-size) calc(var(--led-size) + var(--led-gap))
    );
  }
`;
