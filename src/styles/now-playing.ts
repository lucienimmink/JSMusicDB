import { css } from 'lit';
import { squareArt } from './square-art';
import dialogBackdrop from './dialog-backdrop';
import { flatButton } from './flat-button';
import { focusRingInside } from './focus-ring';

export default css`
  ${dialogBackdrop}
  :host {
    accent-color: var(--primary);
    /* following the playing track; see follow-scroll.ts */
    --follow-scroll: smooth;
    @media (prefers-reduced-motion: reduce) {
      --follow-scroll: auto;
    }
  }
  .wrapper {
    color: var(--text-color);
    background: var(--background);
    /* between the header bar and, on phones, the view switcher bar;
       --np-height is its height, which the parts below slide by. On phones
       it reaches 1px under the bar's top line: where the bar's height isn't
       a whole number of device pixels, the page behind would show through
       as a seam between the two. */
    /* what the controls take at the bottom */
    --controls-room: 109px;
    --np-overlap: 0px;
    /* On phones: how far the art and the controls stay from the edges, and
       the height of the controls. They take what the square art leaves, up to
       where they have air enough; a short screen keeps them close together. */
    --phone-margin: clamp(10px, 5vw, 20px);
    /* the page is over the view switcher bar: its controls stay clear of the
       phone's home bar */
    --phone-home: env(safe-area-inset-bottom, 0px);
    --phone-room: clamp(
      135px,
      calc(var(--np-height) - var(--phone-home) - 100vw),
      248px
    );
    --phone-controls: calc(var(--phone-room) + var(--phone-home));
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
  /* the art covers the whole page, in its middle, as seen through frosted
     glass. The blur is on the art and not a backdrop-filter on .stage, which
     would keep the glass panels in there from seeing the art. */
  .backdrop {
    position: absolute;
    /* past the edges, where the blur would fade out */
    inset: -45px;
    filter: var(--panel-info-filter);
    album-art {
      display: block;
      width: 100%;
      height: 100%;
    }
  }
  /* the large art in the dialog takes over the art's transition name */
  .current-album-art:has(dialog[open]) > album-art {
    view-transition-name: none !important;
  }
  /* the art acts as a button: inside, where an edge around it may be cut off */
  album-art[role='button']:focus-visible {
    ${focusRingInside}
  }
  dialog {
    border: 0;
    border-radius: var(--radius-large);
    box-shadow: var(--dialog-shadow);
    overflow: hidden;
    padding: 0;
    /* the browser's own limit is just under the art on a narrow phone */
    max-width: none;
    max-height: none;
    album-art {
      margin-inline: 0;
      display: block;
      /* as large as the window has room for, however small the image is */
      width: 90vmin;
      height: 90vmin;
      max-width: none;
      max-height: none;
      overflow: hidden;
      cursor: pointer;
    }
  }
  /* the art and the controls */
  .stage {
    background: var(--panel-info-background);
    z-index: 2;
    display: flex;
    flex-direction: column;
    height: var(--np-height);
    position: relative;
  }
  /* The app's own look, and a skin that asks for it: only the colours of the
     art are left. In light a veil in the blurred layer, under the saturation,
     lifts dark art without turning it grey. In dark the veil is nearly black, as
     on the Cast screen (site-src/cast/receiver.css): a grey one dulls. */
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
    .stage {
      background: linear-gradient(
        to top,
        light-dark(rgb(255 255 255 / 36%), rgb(0 0 6 / 60%)),
        light-dark(rgb(255 255 255 / 28%), rgb(0 0 6 / 45%))
      );
    }
    /* white art on a white page keeps its edge */
    .wrapper:not(.smallArt) .album-art > album-art {
      box-shadow: 0 1px 10px rgb(0 0 0 / 0.2);
    }
  }
  /* The playlist, over the stage: a panel of frosted glass at the end on wide
     windows, and a bottom sheet on others. --playlist-progress is how far it
     is open, which a finger sets while it drags the sheet. */
  .playlist-shown {
    --playlist-progress: 1;
  }
  .playlist-pane,
  .playlist-backdrop {
    visibility: hidden;
    .playlist-shown &,
    .dragging-playlist & {
      visibility: visible;
    }
  }
  .playlist-pane {
    position: absolute;
    z-index: 4;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    transition:
      translate var(--motion) var(--slide-easing),
      scale var(--motion) var(--slide-easing),
      opacity var(--motion) var(--slide-easing),
      visibility var(--motion);
    .playlist {
      flex: 1 1 auto;
      min-height: 0;
      box-sizing: border-box;
      overflow-y: auto;
      overscroll-behavior: contain;
      scroll-timeline: --undershoot block;
      /* it scrolls, so it clips what sticks out of its content: the padding
         gives the card's shadow room and the list some air */
      padding: 0.75rem;
      .track-list {
        margin-inline: 0;
      }
      .disc-title {
        margin: 0;
        padding: 1rem 0.875rem 0.375rem;
        font-size: 0.9375rem;
        font-weight: var(--strong-weight);
        &:first-child {
          padding-block-start: 0.25rem;
        }
      }
    }
  }
  /* visible from the start as it opens, so the focus can go there */
  .playlist-shown .playlist-pane {
    transition-duration: var(--motion), var(--motion), var(--motion), 0s;
  }
  .dragging-playlist .playlist-pane,
  .dragging-playlist .playlist-backdrop {
    transition: none;
  }
  /* the same query as WIDE in now-playing.ts */
  @media (min-width: 1000px) {
    .playlist-pane {
      /* further in than a plugin's overlay, such as lyrics, which it may lie
         over: at the same edge the two would look like one */
      --pane-gap: 1.25rem;
      inset-block: var(--pane-gap) calc(var(--controls-room) + var(--pane-gap));
      inset-inline-end: var(--pane-gap);
      width: 22.5rem;
      overflow: hidden;
      border-radius: var(--radius-large);
      background: var(--dialog-backdrop-background);
      backdrop-filter: var(--dialog-backdrop-filter);
      box-shadow: var(--dialog-shadow);
      /* it grows out of its button, and shrinks back into it: that is the
         last of the controls, in the corner below. From there to the page's
         edges: the controls' own inset and padding, and half the button. */
      --button-inset: calc(
        var(--panel-inset) + 2 * var(--panel-padding) + var(--button-size) / 2
      );
      /* the middle of the button's row, which is under the 22px of the time */
      --button-middle: calc(
        var(--panel-gap) + var(--panel-padding) +
          (var(--controls-height) - 22px) / 2
      );
      transform-origin: calc(100% + var(--pane-gap) - var(--button-inset))
        calc(
          100% + var(--controls-room) + var(--pane-gap) - var(--button-middle)
        );
      &:dir(rtl) {
        transform-origin: calc(var(--button-inset) - var(--pane-gap))
          calc(
            100% + var(--controls-room) + var(--pane-gap) - var(--button-middle)
          );
      }
      scale: var(--playlist-progress, 0);
      opacity: var(--playlist-progress, 0);
      /* the list is on the glass itself, not on a card */
      .playlist {
        padding: 0;
      }
      .track-list {
        border-radius: 0;
        background: none;
        box-shadow: none;
      }
      --undershoot-top: 3rem;
    }
    /* as the header bar of a dialog */
    .pane-header {
      flex: 0 0 auto;
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      height: 3rem;
      padding-inline: 0.375rem;
      box-sizing: border-box;
      h3 {
        grid-column: 2;
        margin: 0;
        padding: 0;
        font-size: 1rem;
        font-weight: var(--strong-weight);
      }
    }
    .playlist-backdrop,
    .sheet-handle {
      display: none;
    }
  }
  ${flatButton('.pane-close', { round: true, size: '2.25rem' })}
  .pane-close {
    grid-column: 3;
    justify-self: end;
    svg {
      width: 1rem;
      height: 1rem;
    }
  }
  @media (max-width: 999.98px) {
    .pane-header {
      display: none;
    }
    .playlist-pane {
      inset-inline: 0;
      bottom: 0;
      margin-inline: auto;
      width: min(100%, 40rem);
      height: calc(var(--np-height) - 2.5rem);
      border-radius: var(--radius-large) var(--radius-large) 0 0;
      background: var(--background);
      box-shadow: var(--dialog-shadow);
      translate: 0 calc((1 - var(--playlist-progress, 0)) * 100%);
      .playlist {
        padding-block: 0 calc(0.75rem + var(--phone-home));
      }
      /* its lines: under the handle, and above the 1px under the view
         switcher bar */
      --undershoot-top: 1.75rem;
      &.undershoot::after {
        bottom: var(--np-overlap);
      }
    }
    /* as behind a dialog: only the opacity of the glass changes */
    .playlist-backdrop {
      position: absolute;
      inset: 0;
      z-index: 3;
      touch-action: none;
      background: var(--panel-info-background);
      backdrop-filter: var(--panel-info-filter);
      opacity: var(--playlist-progress, 0);
      transition:
        opacity var(--motion) ease-in-out,
        visibility var(--motion);
    }
    .sheet-handle {
      flex: 0 0 auto;
      display: grid;
      place-items: center;
      height: 1.75rem;
      padding: 0;
      border: 0;
      border-radius: inherit;
      background: none;
      cursor: pointer;
      touch-action: none;
      &::before {
        content: '';
        width: 3rem;
        height: 0.25rem;
        border-radius: 999px;
        background: currentColor;
        color: var(--text-color);
        opacity: 0.25;
      }
      &:hover::before {
        opacity: 0.4;
      }
      &:focus-visible {
        ${focusRingInside}
      }
    }
  }
  /* on a phone, where a skin wants it: a handle to pull the playlist up with.
     Without it the art and the controls do that */
  .playlist-handle {
    display: none;
  }
  @media (max-width: 575.98px) {
    .playlist-handle {
      display: var(--playlist-handle);
      position: absolute;
      z-index: 1;
      inset: auto 0 var(--phone-home);
      width: 100%;
      /* easy to grab, and clear of the buttons on a short screen */
      height: clamp(1rem, calc((var(--phone-room) - 135px) / 2), 2.25rem);
      padding: 0 0 0.5rem;
      align-content: end;
      border: 0;
      background: none;
      cursor: pointer;
      &::before {
        content: '';
        display: block;
        margin: auto;
        width: 2rem;
        height: 0.25rem;
        border-radius: 999px;
        background: var(--text-color);
        opacity: 0.4;
      }
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .playlist-pane,
    .playlist-shown .playlist-pane,
    .playlist-backdrop {
      transition: none;
    }
  }
  .image-wrapper {
    touch-action: none;
    flex-grow: 1;
    position: relative;
    max-height: calc(var(--np-height) - var(--phone-controls));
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
  /* a click on the pause symbol plays on; a swipe still goes to the wrapper */
  .current-album-art > .paused {
    pointer-events: auto;
    cursor: pointer;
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
    box-sizing: border-box;
    height: var(--phone-controls);
    max-height: var(--phone-controls);
    flex: 0 0 auto;
    padding: 0 10px;
    /* the titles lie on the glass itself: a little denser here, so they are
       readable on any art, which still shows down to the bottom */
    background: linear-gradient(
      to bottom,
      transparent,
      rgb(from var(--background) r g b / 40%) 35%
    );
  }
  .container {
    display: block;
  }
  /* The whole of .stage, behind the art and the controls. A visualizer that
     wants to stay clear of those reads, as part of the plugin API:
     --visualizer-art, how wide the art in the middle is, and
     --visualizer-bottom, how much is taken at the bottom. */
  plugin-visualizer {
    --visualizer-bottom: var(--controls-room);
    --visualizer-art: min(100vw, var(--np-height) - var(--visualizer-bottom));
    display: none;
    position: absolute;
    z-index: -1;
    inset: 0 0 auto;
    /* as tall as .stage, under the header bar */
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
      border-radius: var(--radius-control);
    }
  }
  @media (hover: hover) {
    .progress:hover {
      --track-height: calc(1lh + 2 * var(--time-padding-block));
    }
  }
  /* a skin can have it as the sliders of its system: it keeps its height and
     has the handle, which glides along with the bar */
  @container style(--seek: slider) {
    .progress,
    .progress:hover {
      --track-height: var(--seek-track);
    }
    .track {
      background: var(--slider-track-color);
    }
    .progress-bar {
      background: var(--slider-fill);
    }
    .seek-handle {
      --half: calc(var(--seek-thumb-width) / 2 + 4px);
      display: block;
      position: absolute;
      inset: 0 calc(-1 * var(--half));
      overflow-x: clip;
      overflow-y: visible;
      pointer-events: none;
      > div {
        position: absolute;
        inset: 0 var(--half);
        transform: translateX(var(--progress-perc, 0%));
        transition: transform 1s linear;
        &[data-jump] {
          transition: transform var(--motion-fast) ease-out;
        }
        &::before {
          content: '';
          position: absolute;
          top: 50%;
          left: 0;
          width: var(--seek-thumb-width);
          height: var(--seek-thumb-height);
          translate: -50% -50%;
          border-radius: var(--slider-thumb-radius);
          background: var(--slider-thumb);
          box-shadow: var(--slider-thumb-shadow);
        }
      }
    }
    @media (hover: hover) {
      .progress:hover {
        --slider-thumb: var(--slider-thumb-hover);
      }
    }
    .progress:active {
      --slider-thumb: var(--slider-thumb-active);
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
    font-weight: var(--strong-weight);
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
  /* loaded when it is turned on */
  play-on-menu:not(:defined) {
    display: none;
  }
  @media (max-width: 767.98px) {
    .btn:not(.play, .step, .playlist-button),
    upload-action,
    play-on-menu {
      display: none;
    }
    .controls-meta .btn.playlist-button svg {
      width: 20px;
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
  /* The time, the titles and the buttons share the height evenly */
  @media (max-width: 575.98px) {
    .album-art {
      padding: var(--phone-margin);
    }
    .controls-wrapper {
      --dim-opacity: 0.8;
      display: flex;
      flex-direction: column;
      padding: 0 var(--phone-margin)
        calc(
          clamp(4px, calc((var(--phone-room) - 135px) / 4), 20px) +
            var(--phone-home)
        );
    }
    .details-wrapper {
      flex: 1 1 auto;
      display: grid;
      align-content: space-evenly;
    }
    /* the titles grow, and move apart, with the height there is */
    .text-details {
      h4 {
        font-size: clamp(1.25rem, calc(var(--phone-room) / 10), 1.5rem);
      }
      h5 {
        margin-top: clamp(0px, calc((var(--phone-room) - 135px) / 14), 8px);
        font-size: clamp(1rem, calc(var(--phone-room) / 13), 1.125rem);
      }
    }
    /* both groups in one row: play in the middle, the rest at the end */
    .controls {
      grid-area: 2 / 1;
      /* on a narrow phone closer, so next stays clear of the playlist */
      gap: clamp(4px, 30vw - 92px, 24px);
      .btn {
        width: 44px;
        svg {
          width: 24px;
        }
        &.play {
          width: clamp(48px, min(var(--phone-room) - 87px, 23vw - 26px), 64px);
          svg {
            width: 26px;
          }
        }
      }
    }
    .controls-meta {
      position: static;
      place-self: center end;
      /* the last icon, not its button, lines up with the time above */
      margin-inline-end: -12px;
      gap: 0.25rem;
      .btn {
        width: 44px;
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
    height: var(--phone-controls);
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
      --panel-gap: var(--panel-inset);
      --controls-room: calc(
        var(--controls-height) + 2 * var(--panel-padding) + var(--panel-gap)
      );
      --button-size: 44px;
      --button-icon: 20px;
      --play-size: 44px;
      --play-icon: 22px;
      --small-art-size: 200px;
    }
    /* room for larger buttons, and air between the time and the titles */
    @media (min-width: 1000px) and (min-height: 600px) {
      .wrapper {
        --controls-height: 104px;
        --button-size: 48px;
        --button-icon: 24px;
        --play-size: 56px;
        --play-icon: 28px;
        --small-art-size: 240px;
      }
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
      align-self: center;
    }
    .controls {
      width: 33%;
      flex-grow: 1;
      padding-right: 0;
      gap: 1.25rem;
      .btn {
        width: var(--button-size);
        svg {
          width: var(--button-icon);
        }
        &.play {
          width: var(--play-size);
          svg {
            width: var(--play-icon);
          }
        }
      }
    }
    .controls-meta {
      position: static;
      gap: 0.5rem;
      --menu-button-size: var(--button-size);
      --menu-button-icon: var(--button-icon);
      .btn {
        width: var(--button-size);
        svg,
        .plugin-icon {
          width: var(--button-icon);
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
      border-radius: var(--radius-control);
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
      margin: 0 var(--panel-inset) var(--panel-gap);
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
      --small-art-padding: 1rem;
      --controls-room: calc(
        var(--small-art-size) + 2 * var(--small-art-padding) + var(--panel-gap)
      );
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
          calc(var(--panel-padding) + var(--panel-gap))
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
        /* as wide as its buttons, up to those in the middle of the page */
        width: auto;
        max-width: calc(50vw - 128px);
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
  @container style(--art-grows: page) {
    .current-album-art:not(:has(dialog[open])) > album-art {
      ${squareArt}
    }
  }
  @container style(--art-grows: playing) {
    .current-album-art > album-art {
      ${squareArt}
    }
  }
`;
