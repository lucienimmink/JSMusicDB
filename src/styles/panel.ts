import { css } from 'lit';

export default css`
  .panel {
    width: 44vw;
    height: 44vw;
    cursor: pointer;
    background-size: contain;
    position: relative;
    border: 0;
    border-radius: var(--radius-large);
    box-shadow: var(--card-shadow);
    box-sizing: border-box;
    transition: transform 0.15s ease-in-out;

    @media (min-width: 576px) {
      width: 19vw;
      height: 19vw;
    }
    @media (min-width: 768px) {
      width: 15vw;
      height: 15vw;
    }
    @media (min-width: 1024px) {
      width: 14vw;
      height: 14vw;
      max-width: 300px;
      max-height: 300px;
    }
  }
  .panel-home {
    width: 45vw;
    height: 45vw;
    @media (min-width: 768px) {
      width: 167px;
      height: 167px;
    }
    @media (min-width: 1024px) {
      width: 187px;
      height: 187px;
    }
    @media (min-width: 1400px) {
      width: max(208px, 10vw);
      height: max(208px, 10vw);
    }
  }
  .panel-info {
    position: absolute;
    bottom: 0;
    left: 0;
    right: 0;
    padding: var(--radius-medium);
    margin: var(--radius-small);
    border-radius: var(--radius-medium);
    text-align: start;
    pointer-events: none;
    > span {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: white;
      font-weight: 700;
      line-height: 1.3;
    }
    > span.small {
      font-size: 0.82rem;
      font-weight: 400;
      font-feature-settings: 'tnum';
      opacity: 0.8;
    }
  }
`;
