import { css } from 'lit';

export default css`
  ::-moz-selection {
    background-color: var(--letter-color);
    color: var(--primary);
  }
  ::selection {
    background-color: var(--letter-color);
    color: var(--primary);
  }
  ul {
    background-color: var(--primary);
    display: flex;
    height: 50px;
    flex-wrap: wrap;
    padding-left: 0;
    margin-top: 0;
    margin-bottom: 0;
    list-style: none;
    view-transition-name: letter-nav-list;
  }
  li {
    text-align: center;
    align-self: stretch;
    flex-grow: 1;
    box-sizing: border-box;
    position: relative;
    z-index: 1;
    &:hover {
      background-color: var(--letter-background-hover);
    }
  }
  app-link {
    color: var(--letter-color);
    cursor: pointer;
    display: block;
    height: 100%;
  }
  .active {
    app-link {
      background-color: var(--letter-background-active);
    }
  }
`;
