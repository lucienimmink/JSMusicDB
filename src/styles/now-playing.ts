import { css } from 'lit';

export default css`
  /*
   * The visualizer draws in the accent colour. A canvas can't use
   * var(--primary), so the host resolves it here; the 1ms transition fires a
   * transitionend whenever it changes (theme, OS theme, album accent), which
   * is when now-playing redraws the visualizer with it.
   */
  :host {
    accent-color: var(--primary);
    transition: accent-color 1ms;
  }
  .wrapper {
    color: var(--text-color);
    background: var(--background);
    position: fixed;
    top: 50px;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 3;
    overflow: hidden;
  }
  .backdrop {
    position: fixed;
    @media (orientation: landscape) {
      width: 100%;
      margin-top: calc((100vh - 100vw) / 4);
    }
    @media (orientation: portrait) {
      height: 100%;
      margin-left: calc((100vw - 100vh) / 4);
    }
  }
  dialog {
    border: 0;
    border-radius: var(--radius-large);
    box-shadow: var(--dialog-shadow);
    overflow: hidden;
    padding: 0;
    &::backdrop {
      backdrop-filter: blur(5px);
    }
    album-art {
      margin-right: 0;
      margin-left: 0;
      display: block;
      max-width: 90vw;
      max-height: 90vw;
      width: auto;
      height: auto;
      aspect-ratio: 1 / 1;
      overflow: hidden;
      cursor: pointer;
    }
    @media (orientation: landscape) {
      album-art {
        max-width: 90vh;
        max-height: 90vh;
      }
    }
  }
  .top {
    backdrop-filter: blur(5px);
    background: var(--background-seethrough);
    z-index: 2;
    display: flex;
    flex-direction: column;
    height: calc(100vh - 50px);
    position: relative;
    transition: transform 0.2s ease-in-out;
    &.classic-vis {
      background: rgba(0, 0, 0, 0.85);
    }
  }
  .bottom {
    backdrop-filter: blur(5px);
    background: var(--background-seethrough);
    z-index: 1;
    display: block;
    position: absolute;
    left: 0px;
    top: 50px;
    right: 0px;
    height: calc(100vh - 129px);
    overflow-y: auto;
    /* hidden right below .top (its bottom edge is at 100vh - 50px, this
       starts at 50px), so both move as one */
    transform: translateY(calc(100vh - 100px));
    transition: transform 0.2s ease-in-out;
  }
  .bottomShown {
    .top {
      transform: translateY(calc(-100vh + 135px));
    }
    .bottom {
      transform: translateY(calc(35px));
    }
  }
  /* the playlist follows the finger (see now-playing.ts) */
  .dragging-playlist {
    .top {
      transform: translateY(calc(var(--playlist-progress) * (135px - 100vh)));
      transition: none;
    }
    .bottom {
      /* same distance as .top, from just below it */
      transform: translateY(
        calc(100vh - 100px + var(--playlist-progress) * (135px - 100vh))
      );
      transition: none;
    }
  }
  .image-wrapper {
    /* both axes are swipes here (see now-playing.ts) */
    touch-action: none;
    flex-grow: 1;
    position: relative;
    max-height: calc(100vh - 50px - 135px);
  }
  .album-art {
    height: 100%;
    padding: 10px;
    box-sizing: border-box;
    margin: 0px auto;
    z-index: 1;
    position: absolute;
    pointer-events: none;
    > album-art {
      border-radius: var(--radius-large);
    }
  }
  .previous-album-art {
    transform: translateX(-100%);
    z-index: 2;
  }
  .next-album-art {
    transform: translateX(100%);
    z-index: 2;
  }
  /* previous / current / next art move as one strip (see now-playing.ts) */
  .art-moving,
  .art-settling {
    .current-album-art {
      transform: translateX(var(--art-offset));
    }
    .previous-album-art {
      transform: translateX(calc(-100% + var(--art-offset)));
    }
    .next-album-art {
      transform: translateX(calc(100% + var(--art-offset)));
    }
  }
  .art-settling .album-art {
    transition: transform 0.25s ease-out;
  }
  @media (prefers-reduced-motion: reduce) {
    .art-settling .album-art {
      transition: none;
    }
  }
  .controls-wrapper {
    /* above the art strip (z-index 1–2), so the seekbar's hover-time
       tooltip isn't drawn under the album art */
    position: relative;
    z-index: 3;
    touch-action: none;
    height: 135px;
    max-height: 135px;
    flex-grow: 0;
    padding: 0 10px;
    background: linear-gradient(
      to bottom,
      transparent 0%,
      var(--background) 100%
    );
    &.classic-vis {
      background: var(--background);
    }
  }
  .container {
    display: block;
  }
  #visualisation {
    height: 100%;
    display: none;
  }
  canvas {
    z-index: -1;
    position: absolute;
    left: 0;
    top: 0;
    right: 0;
    bottom: 0;
    width: 100%;
    height: 100%;
    display: none;
  }
  /* time + seek bar, styled after a libadwaita GtkScale */
  .time-controls {
    --time-padding-block: 0px;
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
  .time,
  .progress {
    font-size: 0.875rem;
  }
  .time {
    flex-grow: 0;
    white-space: nowrap;
    padding-block: var(--time-padding-block);
    font-variant-numeric: tabular-nums;
    font-family: inherit;
    opacity: var(--dim-opacity);
  }
  /* the shared seekbar (styles/seekbar.ts), as a rounded line centred
     between the times; on hover it grows to exactly their height (same font
     size, so 1lh is their line box, plus their block padding) */
  .progress {
    flex-grow: 1;
    .track {
      top: 50%;
      bottom: auto;
      translate: 0 -50%;
      border-radius: 999px;
    }
  }
  @media (hover: hover) {
    .progress:hover {
      --track-height: calc(1lh + 2 * var(--time-padding-block));
    }
  }
  h4,
  h5 {
    margin: 0;
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow: hidden;
  }
  h4 {
    font-weight: 700;
    font-size: 1.25rem;
  }
  h5 {
    font-weight: 400;
    font-size: 1rem;
  }
  /* subtitle: dimmed text, links only take the accent on hover */
  .text-details {
    --now-playing-accent: var(--primary);
    h5 {
      opacity: var(--dim-opacity);
    }
    app-link {
      --primary: currentColor;
      --primary-hover: var(--now-playing-accent);
    }
  }
  .controls {
    gap: 1rem;
    .btn {
      width: 40px;
      svg {
        width: 20px;
      }
      &.play {
        width: 48px;
        svg {
          width: 22px;
        }
      }
    }
    /* sits in the strip below the buttons, clear of the play button */
    .btn-toggle {
      position: absolute;
      bottom: -20px;
      width: 40px;
      height: 18px;
      aspect-ratio: auto;
      border-radius: 999px;
      opacity: var(--dim-opacity);
      svg {
        width: 16px;
        height: 16px;
      }

      &:hover {
        opacity: 1;
      }
    }
  }

  .details-wrapper {
    display: flex;
    flex-direction: column;
    position: relative;
  }
  .text-details {
    width: 100%;
  }
  .controls {
    justify-content: center;
  }
  .controls-meta {
    justify-content: flex-end;
    position: absolute;
    bottom: 4px;
    right: -10px;
    padding-right: 0;
  }
  .controls-meta {
    gap: 0.5rem;
    .btn {
      width: 36px;
      svg {
        width: 16px;
      }
    }
  }
  .floating-text-details {
    display: none;
    position: absolute;
    left: calc(200px + 1rem);
    right: 0.5rem;
    bottom: 0.5rem;
    height: 200px;
    flex-direction: column;
    justify-content: center;
    padding: var(--radius-large) calc(var(--radius-large) * 2);
    border-radius: var(--radius-large);
    box-sizing: border-box;
    --panel-info-background: linear-gradient(
      to top,
      light-dark(
        rgb(from var(--background2) r g b / 75%),
        rgb(from var(--background2) r g b / 55%)
      ),
      light-dark(
        rgb(from var(--background2) r g b / 65%),
        rgb(from var(--background2) r g b / 45%)
      )
    );
    color: var(--text-color);
    text-shadow: 0 1px 2px light-dark(transparent, rgb(0 0 0 / 0.4));
    h4 {
      font-size: 4rem;
    }
    h5 {
      font-size: 2rem;
      opacity: 0.8;
    }
  }
  .bottom {
    .playlist {
      height: calc(100vh - 155px);
      lit-virtualizer {
        height: calc(100vh - 155px);
      }
      track-in-list {
        width: 100%;
        cursor: pointer;
      }
    }
  }
  .error {
    background: var(--background);
    height: 135px;
    font-size: 1.5rem;
    display: flex;
    align-items: center;
    vertical-align: middle;
    justify-content: center;
  }
  @media (min-width: 576px) {
    #visualisation {
      &.active {
        display: block;
        width: 100vw;
        height: 100vh;
        position: absolute;
        canvas {
          display: block;
        }
      }
    }
    .details-wrapper {
      flex-direction: row;
    }
    .image-wrapper {
      max-height: calc(100vh - 50px - 85px);
    }
    .text-details {
      width: 33%;
      flex-grow: 0;
    }
    .controls {
      width: 33%;
      flex-grow: 1;
      padding-right: 0;
      gap: 1.25rem;
      .btn {
        width: 40px;
        svg {
          width: 20px;
        }
        &.play {
          width: 44px;
          svg {
            width: 22px;
          }
        }
      }
      .btn-toggle {
        bottom: -19px;
        width: 40px;
        height: 18px;
      }
    }
    .error {
      height: 85px;
    }
    .controls-meta {
      position: static;
      gap: 0.5rem;
      .btn {
        width: 44px;
        svg {
          width: 20px;
        }
      }
    }
    /* keeps the time readable over the visualisation */
    .time-controls {
      --time-padding-block: 2px;
    }
    .time {
      background: var(--background-floating-text);
      backdrop-filter: blur(3px);
      padding-inline: 8px;
      border-radius: 999px;
    }
    /* small art only applies here; small screens ignore the setting */
    .smallArt {
      .previous-album-art,
      .next-album-art {
        display: none;
      }
      .controls-wrapper {
        height: 85px;
        max-height: 85px;
      }
      .current-album-art {
        height: 200px;
        width: 200px;
        margin: 0;
        bottom: 0.5rem;
        left: 0.5rem;
        position: absolute;
        padding: 0;
        border: 1px solid var(--background2);
        border-radius: var(--radius-large);
        overflow: hidden;
        box-shadow: var(--card-shadow);
        cursor: pointer;
        pointer-events: all;
      }
      canvas {
        height: calc(100vh - 50px);
      }
      .floating-text-details {
        display: flex;
      }
      .text-details {
        opacity: 0;
      }
    }
    .bottom {
      .playlist {
        padding: 0 10vw;
        track-in-list {
          width: 80vw;
        }
      }
    }

    .album-art {
      position: relative;
    }
    /* the current art spans the full width here; its neighbours sit one
       full width to either side, off screen until the art is swiped */
    .previous-album-art,
    .next-album-art {
      position: absolute;
      inset: 0;
    }
  }
  /* notihng is playing */
  h3 {
    font-weight: 400;
  }
  app-link {
    color: var(--primary);
    .icon {
      width: 20px;
      margin: 0 0.25rem;
      display: inline-block;
      top: 5px;
      position: relative;
    }
  }
  h3 {
    @media (min-width: 576px) {
      padding-top: 1.5rem;
    }
  }
`;
