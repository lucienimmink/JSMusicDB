import { css } from 'lit';

export default css`
  :host {
    accent-color: var(--primary);
    transition: accent-color 1ms;
  }
  .wrapper {
    color: var(--text-color);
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
  .dragging-playlist {
    .top {
      transform: translateY(calc(var(--playlist-progress) * (135px - 100vh)));
      transition: none;
    }
    .bottom {
      transform: translateY(
        calc(100vh - 100px + var(--playlist-progress) * (135px - 100vh))
      );
      transition: none;
    }
  }
  .image-wrapper {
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
    .time-controls {
      --time-padding-block: 2px;
    }
    .time {
      background: var(--background-floating-text);
      backdrop-filter: blur(3px);
      padding-inline: 8px;
      border-radius: 999px;
    }
    .wrapper:not(.smallArt) {
      --big-art-inset: 0.5rem;
      --big-art-padding: 0.5rem;
      --big-art-toggle-space: 2rem;
      --big-art-panel-height: calc(85px + 2 * var(--big-art-padding));
      .image-wrapper {
        min-height: 0;
        max-height: calc(
          100vh -
            50px - var(--big-art-panel-height) - var(--big-art-toggle-space)
        );
      }
      .controls-wrapper,
      .controls-wrapper.classic-vis {
        box-sizing: border-box;
        height: var(--big-art-panel-height);
        max-height: none;
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        margin: 0 var(--big-art-inset) var(--big-art-toggle-space);
        padding: var(--big-art-padding) calc(var(--big-art-padding) * 2);
        border-radius: var(--radius-large);
        background: var(--panel-info-background);
        box-shadow: 0 2px 8px rgb(0 0 0 / 0.2);
        isolation: isolate;
        &::before {
          content: '';
          position: absolute;
          inset: 0;
          z-index: -1;
          border-radius: inherit;
          backdrop-filter: var(--panel-info-filter);
          opacity: var(--panel-info-opacity);
        }
      }
      .details-wrapper {
        flex-grow: 1;
      }
      .time {
        background: var(--background3);
        opacity: 1;
      }
      .controls .btn-toggle {
        bottom: calc(-1 * (var(--big-art-padding) + 0.25rem + 18px));
      }
    }
    .smallArt {
      --small-art-size: 200px;
      --small-art-inset: 0.5rem;
      --small-art-padding: 1rem;
      --small-art-controls: 85px;
      --small-art-gap: 0.5rem;
      --small-art-toggle-space: 2rem;
      --small-art-text-start: calc(
        var(--small-art-inset) + var(--small-art-padding) +
          var(--small-art-size) + calc(var(--radius-large) * 2)
      );
      --small-art-panel-bottom: calc(
        -1 * (var(--small-art-controls) + var(--small-art-gap))
      );
      .previous-album-art,
      .next-album-art {
        display: none;
      }
      .controls-wrapper,
      .controls-wrapper.classic-vis {
        height: var(--small-art-controls);
        max-height: var(--small-art-controls);
        margin: 0 calc(var(--small-art-inset) + var(--small-art-padding))
          calc(var(--small-art-gap) + var(--small-art-toggle-space))
          var(--small-art-text-start);
        padding: 0;
        background: none;
        display: flex;
        flex-direction: column;
      }
      .details-wrapper {
        flex-grow: 1;
      }
      .time {
        background: var(--background3);
        opacity: 1;
      }
      .text-details {
        display: none;
      }
      .controls:not(.controls-meta) {
        margin-left: calc(
          var(--small-art-inset) +
            var(--small-art-padding) - var(--small-art-text-start)
        );
        pointer-events: none;
        .btn {
          pointer-events: auto;
        }
      }
      .controls-meta {
        position: absolute;
        top: 0;
        right: 0;
        bottom: 0;
      }
      .controls .btn-toggle {
        bottom: calc(-1 * (var(--small-art-gap) + 0.25rem + 18px));
      }
      .current-album-art {
        height: var(--small-art-size);
        width: var(--small-art-size);
        margin: 0;
        bottom: calc(var(--small-art-panel-bottom) + var(--small-art-padding));
        left: calc(var(--small-art-inset) + var(--small-art-padding));
        position: absolute;
        padding: 0;
        border-radius: calc(var(--radius-large) / 2);
        overflow: hidden;
        box-shadow: var(--card-shadow);
        cursor: pointer;
        pointer-events: all;
        > album-art {
          border-radius: inherit;
        }
      }
      canvas {
        height: calc(100vh - 50px);
      }
      .floating-text-details {
        display: flex;
        left: var(--small-art-inset);
        right: var(--small-art-inset);
        bottom: var(--small-art-panel-bottom);
        height: calc(var(--small-art-size) + 2 * var(--small-art-padding));
        padding-left: calc(
          var(--small-art-text-start) - var(--small-art-inset)
        );
        padding-bottom: calc(var(--small-art-controls) + var(--small-art-gap));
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
    .previous-album-art,
    .next-album-art {
      position: absolute;
      inset: 0;
    }
  }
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
