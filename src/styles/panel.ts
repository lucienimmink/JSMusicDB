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
  .panel-background {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;
    border-radius: inherit;
    transition: 0.15s ease-in-out;
    background-size: cover;
    background-position: 50%;
  }
  .panel-info {
    position: absolute;
    padding: 5px;
    bottom: 0;
    left: 0;
    right: 0;
    background: linear-gradient(180deg, transparent 0, rgba(0, 0, 0, 0.75) 80%);
    backdrop-filter: blur(1px);
    margin: -1px;
    transition: 0.15s ease-in-out;
    overflow: hidden;
    text-align: center;
    text-shadow: 0 0 3px #000;
    > span {
      display: block;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: white;
      padding: 0 10px;
    }
  }
`;
