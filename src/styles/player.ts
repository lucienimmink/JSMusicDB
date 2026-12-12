import { css } from 'lit';

export default css`
  :host {
    --player-accent: var(--primary);
    /* frosted glass, floating: a card with a hairline edge and the shade of
       a popover */
    display: block;
    background: var(--panel-info-background);
    backdrop-filter: var(--panel-info-filter);
    color: var(--text-color);
    text-shadow: 0 1px 2px light-dark(transparent, rgb(0 0 0 / 0.4));
    border: 1px solid var(--headerbar-shade);
    border-radius: var(--radius-large);
    box-shadow: var(--dialog-shadow);
    transition: var(--colour-transition);
  }
  ::selection {
    background-color: var(--primary);
    color: var(--letter-color);
  }
  audio {
    display: none;
  }
  /* the album art, the full height of the card, then the progress bar along
     the top of the rest, starting next to the art */
  .player {
    display: flex;
    height: 100%;
  }
  .main {
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-width: 0;
  }
  /* clear of the card's rounded corner at its end, with a round end. It
     sits on the card's top edge, so on hover it grows down into the card,
     and the time under the pointer shows inside the card too. */
  .progress {
    flex: 0 0 auto;
    margin-inline-end: var(--radius-large);
    &::before {
      inset: 0 0 -10px;
    }
    &::after {
      top: calc(var(--track-height) + 6px);
      bottom: auto;
      transition:
        opacity 0.15s ease-out,
        top 0.15s ease-out;
    }
    @media (prefers-reduced-motion: reduce) {
      &::after {
        transition: none;
      }
    }
    .track {
      top: 0;
      bottom: auto;
      border-end-end-radius: 999px;
      border-start-end-radius: 999px;
    }
  }
  .row {
    display: flex;
    flex-direction: row;
    align-items: center;
    flex: 1 1 auto;
    min-height: 0;
    gap: 12px;
    padding-inline: 12px;
  }
  .art {
    flex: 0 0 auto;
    display: block;
    width: 75px;
    height: 75px;
    overflow: hidden;
    /* the card's corners at its start */
    border-start-start-radius: calc(var(--radius-large) - 1px);
    border-end-start-radius: calc(var(--radius-large) - 1px);
    album-art {
      display: block;
      border-radius: inherit;
      width: 75px;
      height: 75px;
    }
  }
  .details {
    color: var(--text-color);
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 2px;
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    app-link {
      --primary: currentColor;
      --primary-hover: var(--player-accent);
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
    line-height: 1.25;
    @media (min-width: 576px) {
      font-size: 1.5rem;
    }
  }
  h5 {
    font-weight: 400;
    font-size: 1.0625rem;
    line-height: 1.3;
    opacity: var(--dim-opacity);
    @media (min-width: 576px) {
      font-size: 1.125rem;
    }
    .album-details {
      display: none;
      @media (min-width: 576px) {
        display: inline;
      }
    }
  }
  .controls {
    flex: 0 0 auto;
    gap: 6px;
    padding-inline-end: 0;
    .btn {
      width: 40px;
      svg {
        width: 20px;
      }
      &.play {
        width: 48px;
      }
      &.lg-up {
        display: none;
        @media (min-width: 768px) {
          display: flex;
        }
      }
    }
  }
  @media (min-width: 576px) {
    .row {
      gap: 16px;
      padding-inline: 16px;
    }
    .controls {
      gap: 8px;
      .btn {
        width: 44px;
        svg {
          width: 22px;
        }
        &.play {
          width: 52px;
        }
      }
    }
  }
  .error {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    justify-content: center;
    opacity: var(--dim-opacity);
  }
`;
