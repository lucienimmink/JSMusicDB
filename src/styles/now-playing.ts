import { css } from 'lit';
import dialogBackdrop from './dialog-backdrop';

export default css`
  ${dialogBackdrop}
  :host {
    accent-color: var(--primary);
  }
  .wrapper {
    color: var(--text-color);
    background: var(--background);
    /* between the header bar and, on phones, the view switcher bar;
       --np-height is its height, which the parts below slide by. On phones
       it reaches 1px under the bar's top line: where the bar's height isn't
       a whole number of device pixels, the page behind would show through
       as a seam between the two. */
    --np-overlap: 0px;
    @media (max-width: 575.98px) {
      --np-overlap: 1px;
    }
    --np-height: calc(
      100dvh - var(--headerbar-height) - var(--switcher-height, 0px) +
        var(--np-overlap)
    );
    position: fixed;
    inset: var(--headerbar-height) 0
      calc(var(--switcher-height, 0px) - var(--np-overlap));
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
  /* the large art in the dialog takes over the art's transition name */
  .current-album-art:has(dialog[open]) > album-art {
    view-transition-name: none !important;
  }
  /* the art acts as a button: inside, where an edge around it may be cut off */
  album-art[role='button']:focus-visible {
    outline: 2px solid var(--focus-ring);
    outline-offset: -2px;
  }
  dialog {
    border: 0;
    border-radius: var(--radius-large);
    box-shadow: var(--dialog-shadow);
    overflow: hidden;
    padding: 0;
    album-art {
      margin-inline: 0;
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
  .top,
  .bottom {
    background: var(--background-seethrough);
    transition: transform 0.2s ease-in-out;
    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  }
  .top {
    z-index: 2;
    display: flex;
    flex-direction: column;
    height: var(--np-height);
    position: relative;
  }
  .bottom {
    z-index: 1;
    position: absolute;
    inset-inline: 0;
    top: 50px;
    /* what .top leaves free once it has slid up */
    height: calc(var(--np-height) - 85px);
    transform: translateY(calc(var(--np-height) - 50px));
    /* its bottom undershoot above the 1px under the view switcher bar */
    &.undershoot::after {
      bottom: var(--np-overlap);
    }
    /* .playlist scrolls, so it clips what sticks out of its content: the
       padding gives the card's shadow room and the list some air */
    .playlist {
      box-sizing: border-box;
      height: 100%;
      overflow-y: auto;
      scroll-timeline: --undershoot block;
      padding-block: 1.5rem;
      track-in-list {
        width: 100%;
        cursor: pointer;
      }
    }
  }
  .bottomShown {
    .top {
      transform: translateY(calc(85px - var(--np-height)));
    }
    .bottom {
      transform: translateY(35px);
    }
  }
  .dragging-playlist {
    .top,
    .bottom {
      transition: none;
    }
    .top {
      transform: translateY(
        calc(var(--playlist-progress) * (85px - var(--np-height)))
      );
    }
    .bottom {
      transform: translateY(
        calc(
          var(--np-height) - 50px + var(--playlist-progress) *
            (85px - var(--np-height))
        )
      );
    }
  }
  .image-wrapper {
    touch-action: none;
    flex-grow: 1;
    position: relative;
    max-height: calc(var(--np-height) - 135px);
  }
  .album-art {
    container-type: size;
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    padding: 10px;
    box-sizing: border-box;
    margin: 0 auto;
    z-index: 1;
    position: absolute;
    pointer-events: none;
    /* on a change of track the art next to the current one takes its place:
       the same element, so it slides there from wherever it is, also from
       halfway or from where a swipe let go */
    transition: transform var(--motion) var(--slide-easing);
    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
    /* the largest square that fits: the box is the art itself, for the
       player's art to grow into */
    > album-art {
      display: block;
      width: min(100cqw, 100cqh);
      height: min(100cqw, 100cqh);
      border-radius: var(--radius-large);
    }
    /* art from elsewhere fades in, in its place */
    &.fade-in {
      transition: opacity var(--motion) linear;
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
  /* it follows the finger */
  .art-moving {
    .album-art {
      transition: none;
    }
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
  .controls-wrapper {
    position: relative;
    z-index: 3;
    touch-action: none;
    height: 135px;
    max-height: 135px;
    flex-grow: 0;
    padding: 0 10px;
    background: linear-gradient(to bottom, transparent, var(--background));
  }
  .container {
    display: block;
  }
  /* The whole of .top, behind the art and the controls. A visualizer that
     wants to stay clear of those reads, as part of the plugin API:
     --visualizer-art, how wide the art in the middle is, and
     --visualizer-bottom, how much is taken at the bottom. */
  plugin-visualizer {
    --visualizer-bottom: 133px;
    --visualizer-art: min(100vw, var(--np-height) - var(--visualizer-bottom));
    display: none;
    position: absolute;
    z-index: -1;
    inset: 0 0 auto;
    /* as tall as .top, under the header bar: any taller and it hangs
       over the playlist when that is slid up */
    height: var(--np-height);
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
  h3 {
    font-weight: 400;
    @media (min-width: 576px) {
      padding-top: 1.5rem;
    }
  }
  /* "nothing is playing": links with an inline icon */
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
  .details-wrapper {
    display: flex;
    flex-direction: column;
    position: relative;
  }
  .text-details {
    --now-playing-accent: var(--primary);
    width: 100%;
    /* titles that slide in and out stay clear of the time above */
    overflow: clip;
    h5 {
      opacity: var(--dim-opacity);
    }
    app-link {
      --primary: currentColor;
      --primary-hover: var(--now-playing-accent);
    }
  }
  .controls {
    justify-content: center;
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
  /* plugins' buttons sit among the page's own (plugin-actions) */
  plugin-actions {
    display: contents;
  }
  /* a plugin's overlay, such as lyrics: over the art, above the controls */
  plugin-overlay {
    position: absolute;
    inset: 0;
    z-index: 3;
  }
  .controls-meta .plugin-icon {
    width: 16px;
  }
  /* on narrow screens all but play, previous, next and the playlist's button
     are in a menu */
  now-playing-menu {
    display: none;
  }
  @media (max-width: 767.98px) {
    .btn:not(.play, .step, .btn-toggle),
    upload-action,
    play-on-menu {
      display: none;
    }
    /* play in the middle */
    .controls {
      padding-inline-end: 0;
    }
    now-playing-menu {
      display: inline-flex;
    }
  }
  .controls-meta {
    justify-content: flex-end;
    position: absolute;
    bottom: 4px;
    right: -10px;
    padding-right: 0;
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
    align-content: center;
    padding: var(--radius-large) calc(var(--radius-large) * 2);
    border-radius: var(--radius-large);
    box-sizing: border-box;
    h4 {
      font-size: 4rem;
    }
    h5 {
      font-size: 2rem;
      opacity: 0.8;
    }
  }
  .error {
    background: var(--background);
    height: 135px;
    font-size: 1.5rem;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  @media (min-width: 768px) {
    plugin-visualizer {
      display: block;
    }
  }
  @media (min-width: 576px) {
    .wrapper {
      --panel-inset: 0.5rem;
      --panel-padding: 0.5rem;
      --controls-height: 85px;
      --toggle-space: 2rem;
    }
    .image-wrapper {
      min-height: 0;
      max-height: none;
    }
    .controls-wrapper {
      display: flex;
      flex-direction: column;
      flex-shrink: 0;
    }
    .details-wrapper {
      flex-direction: row;
      flex-grow: 1;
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
      .btn.play {
        width: 44px;
      }
      .btn-toggle {
        bottom: calc(-1 * (var(--panel-padding) + 0.25rem + 18px));
      }
    }
    .controls-meta {
      position: static;
      gap: 0.5rem;
      .btn {
        width: 44px;
        svg,
        .plugin-icon {
          width: 20px;
        }
      }
    }
    .error {
      height: 85px;
    }
    .time-controls {
      --time-padding-block: 2px;
    }
    .time {
      background: var(--background3);
      opacity: 1;
      padding-inline: 8px;
      border-radius: 999px;
    }
    .bottom .playlist {
      padding-inline: 10vw;
    }
    .album-art {
      position: relative;
    }
    .previous-album-art,
    .next-album-art {
      position: absolute;
      inset: 0;
    }

    .wrapper:not(.smallArt) .controls-wrapper {
      box-sizing: border-box;
      height: calc(var(--controls-height) + 2 * var(--panel-padding));
      max-height: none;
      margin: 0 var(--panel-inset) var(--toggle-space);
      padding: var(--panel-padding) calc(var(--panel-padding) * 2);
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

    .smallArt {
      --small-art-size: 200px;
      --small-art-padding: 1rem;
      --small-art-edge: calc(var(--panel-inset) + var(--small-art-padding));
      --small-art-text-start: calc(
        var(--small-art-edge) + var(--small-art-size) + var(--radius-large) * 2
      );
      --small-art-panel-bottom: calc(
        -1 * (var(--controls-height) + var(--panel-padding))
      );
      /* all in the one small place: the old art fades out over the new */
      .album-art {
        transform: none;
        transition:
          opacity var(--motion) linear,
          display var(--motion) allow-discrete;
        @media (prefers-reduced-motion: reduce) {
          transition: none;
        }
      }
      .previous-album-art,
      .next-album-art {
        display: none;
        opacity: 0;
      }
      .controls-wrapper {
        height: var(--controls-height);
        max-height: var(--controls-height);
        margin: 0 var(--small-art-edge)
          calc(var(--panel-padding) + var(--toggle-space))
          var(--small-art-text-start);
        padding: 0;
        background: none;
      }
      .text-details {
        display: none;
      }
      .controls:not(.controls-meta) {
        margin-left: calc(var(--small-art-edge) - var(--small-art-text-start));
        pointer-events: none;
        .btn {
          pointer-events: auto;
        }
      }
      .controls-meta {
        position: absolute;
        inset-block: 0;
        right: 0;
      }
      /* above the glass panel with the art and the title */
      plugin-overlay {
        bottom: calc(
          var(--small-art-size) + 2 * var(--small-art-padding) +
            var(--small-art-panel-bottom)
        );
      }
      .album-art {
        height: var(--small-art-size);
        width: var(--small-art-size);
        margin: 0;
        inset: auto;
        bottom: calc(var(--small-art-panel-bottom) + var(--small-art-padding));
        left: var(--small-art-edge);
        position: absolute;
        padding: 0;
        border-radius: calc(var(--radius-large) / 2);
        overflow: hidden;
        box-shadow: var(--card-shadow);
        cursor: pointer;
        > album-art {
          border-radius: inherit;
        }
      }
      .current-album-art {
        pointer-events: auto;
      }
      plugin-visualizer {
        --visualizer-art: 0px;
        --visualizer-bottom: calc(
          var(--small-art-size) + 2 * var(--small-art-padding) +
            var(--toggle-space)
        );
      }
      .floating-text-details {
        display: grid;
        inset-inline: var(--panel-inset);
        bottom: var(--small-art-panel-bottom);
        height: calc(var(--small-art-size) + 2 * var(--small-art-padding));
        padding-left: calc(var(--small-art-text-start) - var(--panel-inset));
        padding-bottom: calc(var(--controls-height) + var(--panel-padding));
      }
    }
  }
`;
