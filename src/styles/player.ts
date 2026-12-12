import { css } from 'lit';

export default css`
  :host {
    --player-accent: var(--primary);
    /* frosted glass, with a libadwaita bottom bar's shade above it */
    background: var(--panel-info-background);
    backdrop-filter: var(--panel-info-filter);
    color: var(--text-color);
    text-shadow: 0 1px 2px light-dark(transparent, rgb(0 0 0 / 0.4));
    border-top: 1px solid var(--headerbar-shade);
    box-shadow: 0 -2px 4px var(--headerbar-soft-shade);
    transition: var(--colour-transition);
  }
  ::selection {
    background-color: var(--primary);
    color: var(--letter-color);
  }
  audio {
    display: none;
  }
  .player {
    display: flex;
    flex-direction: column;
    height: 100%;
  }
  .progress {
    flex: 0 0 auto;
  }
  .row {
    display: flex;
    flex-direction: row;
    align-items: center;
    flex: 0 0 75px;
    height: 75px;
    gap: 12px;
    padding-inline: 12px;
  }
  .art {
    flex: 0 0 auto;
    align-self: flex-end;
    display: block;
    width: 75px;
    height: 75px;
    margin-inline-start: -12px;
    overflow: hidden;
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
    .art {
      margin-inline-start: -16px;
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
