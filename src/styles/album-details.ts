import { css } from 'lit';
import { squareArt } from './square-art';

export default css`
  .dummy {
    filter: blur(4px);
    opacity: 0.8;
  }
  .jumbotron {
    color: var(--text-color);
    background: var(--background2);
    padding: 1rem;
    overflow: hidden;
    transition: var(--colour-transition);
    border-bottom: 1px solid var(--border-colour);
    position: relative;
    isolation: isolate;
    @media (min-width: 1024px) {
      padding: 2rem;
      /* not in the keyframes: Chrome keeps the colour of the theme it had there
         when the theme changes */
      background: var(--background2-seethrough);
      animation: jumbotron;
    }
  }
  .backdrop {
    position: absolute;
    inset: 0;
    z-index: -1;
    background-size: cover;
    background-position: center;
    filter: blur(24px) saturate(1.2);
    transform: scale(1.2);
    transform-origin: center !important;
    opacity: calc(0.12 * var(--album-header-art));
    pointer-events: none;
  }
  /* as behind Now playing: only the colours of the art are left, under a veil
     that keeps the text readable */
  @container style(--soft-backdrop: 1) {
    .backdrop {
      --soft-blur: min(120px, 17vw);
      inset: calc(-2 * var(--soft-blur));
      filter: blur(var(--soft-blur)) saturate(var(--soft-saturation));
      transform: none;
      opacity: var(--album-header-art);
      &::after {
        content: '';
        position: absolute;
        inset: 0;
        background: light-dark(rgb(255 255 255 / 64%), transparent);
      }
    }
    .jumbotron::after {
      content: '';
      position: absolute;
      inset: 0;
      z-index: -1;
      pointer-events: none;
      opacity: var(--album-header-art);
      background: light-dark(rgb(255 255 255 / 36%), rgb(0 0 6 / 60%));
    }
  }
  album-art {
    flex: 0 0 125px;
    max-width: 125px;
    width: 125px;
    height: 125px;
    max-height: 125px;
    margin-right: 1rem;
    border-radius: var(--radius-large);
    box-shadow: var(--card-shadow);
    transition: var(--colour-transition);
    cursor: pointer;
    &:has(~ album-art-overlay[open]) {
      view-transition-name: none !important;
    }
    @media (min-width: 1024px) {
      margin-left: -42px;
      flex: 0 0 190px;
      max-width: 190px;
      width: 190px;
      height: 190px;
      max-height: 190px;
      animation: album-art-shrink;
    }
  }
  .details {
    display: flex;
    flex-direction: column;
    width: calc(100% - 127px - 1rem);
    @media (min-width: 1024px) {
      width: calc(100% - 190px - 1rem);
    }
  }
  h2,
  h3,
  h4 {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin: 0;
    flex-grow: 0;
    font-weight: 400;
  }
  h2 {
    font-weight: var(--title-weight);
    margin-top: -5px;
    font-size: 1.5rem;
  }
  h3 {
    font-size: 1.25rem;
    flex-grow: 1;
  }
  h4 {
    font-size: 1rem;
    text-overflow: unset;
    span {
      display: none;
    }
  }
  /* play, queue and what plugins add: one gap between all of them, on a
     next line where they do not fit */
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin-top: 0.5rem;
    .btn {
      margin: 0;
    }
    span {
      display: none;
    }
  }
  h3,
  h4 {
    .muted svg {
      width: 1rem;
      position: relative;
      top: 3px;
      transition: var(--colour-transition);
    }
  }
  h3 .muted svg {
    top: 2px;
  }
  @media (min-width: 1024px) {
    @keyframes jumbotron {
      to {
        backdrop-filter: blur(calc(2px * var(--frosted-glass)));
        padding: 1rem 2rem;
      }
    }
    @keyframes album-art-shrink {
      to {
        flex: 0 0 75px;
        max-width: 75px;
        width: 75px;
        height: 75px;
        max-height: 75px;
        margin-right: 0.5rem;
      }
    }
    h3 .muted {
      opacity: 0;
      animation: h3muted;
    }
    @keyframes h3muted {
      to {
        opacity: 0.6;
      }
    }
    h2 {
      font-size: 3rem;
      animation: h2;
      span {
        display: inline;
      }
    }
    @keyframes h2 {
      to {
        font-size: 2.5rem;
      }
    }
    h3 {
      font-size: 1.5rem;
      animation: h3;
    }
    @keyframes h3 {
      to {
        font-size: 1.2rem;
      }
    }
    @keyframes h4-text {
      to {
        height: 0;
        opacity: 0;
        transform: scale(0);
      }
    }
    h4 {
      animation: h4-text;
      height: 1.3rem;
      overflow: visible;
      span {
        display: inline;
      }
    }
    .actions {
      animation: h4-text;
      height: 2.5rem;
      span {
        display: inline;
      }
    }
    :host * {
      animation-timing-function: linear;
      animation-fill-mode: forwards;
      animation-timeline: scroll(root);
      animation-range: 0 160px;
      transform-origin: left;
    }
  }
  @container style(--art-grows: page) {
    album-art:not(:has(~ album-art-overlay[open])) {
      ${squareArt}
    }
  }
`;
