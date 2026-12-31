import { css } from 'lit';

export default css`
  .md-up,
  .md-up-inline,
  .lg-up,
  .lg-up-inline {
    display: none;
  }
  @media (min-width: 576px) {
    .md-up {
      display: block;
    }
    .md-up-inline {
      display: inline;
    }
    .sm-only {
      display: none;
    }
  }
  @media (min-width: 768px) {
    .lg-up {
      display: block;
    }
    .lg-up-inline {
      display: inline;
    }
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    clip-path: inset(50%);
    border: 0;
  }
`;
