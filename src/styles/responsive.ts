import { css } from 'lit';

/*
 * Breakpoints:
 *   sm   0 – 575px
 *   md   576 – 767px
 *   lg   768 – 1023px
 *   xl   1024 – 1399px
 *   xxl  1400px and up
 *
 * These are the only widths media queries may use, app-wide. They are
 * literals because var() does not work in @media and @custom-media has not
 * shipped in all browsers yet.
 *
 * .<size>-up(-inline|-flex) shows an element from that breakpoint up.
 */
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
  .md-up {
    @media (min-width: 576px) {
      display: block;
    }
  }
  .md-up-inline {
    @media (min-width: 576px) {
      display: inline;
    }
  }
  .md-up-flex {
    @media (min-width: 576px) {
      display: flex;
    }
  }
  .lg-up {
    @media (min-width: 768px) {
      display: block;
    }
  }
  .lg-up-inline {
    @media (min-width: 768px) {
      display: inline;
    }
  }
  .lg-up-flex {
    @media (min-width: 768px) {
      display: flex;
    }
  }
  .xl-up {
    @media (min-width: 1024px) {
      display: block;
    }
  }
  .xl-up-inline {
    @media (min-width: 1024px) {
      display: inline;
    }
  }
  .xl-up-flex {
    @media (min-width: 1024px) {
      display: flex;
    }
  }
  .xxl-up {
    @media (min-width: 1400px) {
      display: block;
    }
  }
  .xxl-up-inline {
    @media (min-width: 1400px) {
      display: inline;
    }
  }
  .xxl-up-flex {
    @media (min-width: 1400px) {
      display: flex;
    }
  }
  .sm-only {
    @media (min-width: 576px) {
      display: none;
    }
  }
  .lg-down {
    @media (min-width: 1024px) {
      display: none;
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
