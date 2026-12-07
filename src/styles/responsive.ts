import { css } from 'lit';

export default css`
  .md-up,
  .md-up-inline,
  .md-up-flex,
  .lg-up,
  .lg-up-inline,
  .lg-up-flex,
  .xl-up,
  .xl-up-inline,
  .xl-up-flex,
  .xxl-up,
  .xxl-up-inline,
  .xxl-up-flex {
    display: none;
  }
  @media (min-width: 576px) {
    .md-up {
      display: block;
    }
    .md-up-inline {
      display: inline;
    }
    .md-up-flex {
      display: flex;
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
    .lg-up-flex {
      display: flex;
    }
  }
  @media (min-width: 1024px) {
    .xl-up {
      display: block;
    }
    .xl-up-inline {
      display: inline;
    }
    .xl-up-flex {
      display: flex;
    }
    .lg-down {
      display: none;
    }
  }
  @media (min-width: 1400px) {
    .xxl-up {
      display: block;
    }
    .xxl-up-inline {
      display: inline;
    }
    .xxl-up-flex {
      display: flex;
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
  .md-down {
    display: block;
  }
`;
