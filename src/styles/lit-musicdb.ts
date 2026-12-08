import { css } from 'lit';

export default css`
  main {
    touch-action: pan-y pinch-zoom;
  }
  main-header {
    height: 50px;
    margin: 0;
    padding: 0;
    position: fixed;
    left: env(titlebar-area-x, 0);
    top: env(titlebar-area-y, 0);
    width: 100%;
    z-index: 4;
    view-transition-name: main-header;
  }
  letter-nav {
    position: fixed;
    inset-inline: 0;
    top: 50px;
    z-index: 2;
    display: none;
    view-transition-name: letter-nav;
    @media (min-width: 1024px) {
      display: block;
    }
  }
  side-nav {
    display: none;
    &[full] {
      display: block;
    }
    @media (min-width: 1024px) {
      display: block;
    }
  }
  #outlet {
    margin-top: 50px;
    display: block;
    padding-bottom: 50px;
    min-height: calc(100vh - 100px);
    &.player {
      padding-bottom: 90px;
    }
    @media (min-width: 1024px) {
      margin-top: 100px;
      margin-left: 75px;
      min-height: calc(100vh - 150px);
      &.player {
        min-height: calc(100vh - 190px);
      }
    }
  }
  lit-player {
    position: fixed;
    inset-inline: 0;
    bottom: 0;
    /* 1px border + 4px progress bar + 75px row */
    height: 80px;
    box-sizing: border-box;
    z-index: 2;
    view-transition-name: player;
  }
  track-info-modal {
    position: fixed;
    z-index: 5;
  }
  .loading-wrapper {
    background: var(--background);
    color: var(--text-color);
    z-index: 101;
    position: fixed;
    inset: 0;
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    transition:
      opacity 1s ease-out,
      display 1s allow-discrete;
    &[hidden] {
      display: none;
      opacity: 0;
      pointer-events: none;
    }
    @media (prefers-reduced-motion: reduce) {
      transition: none;
    }
  }
`;
