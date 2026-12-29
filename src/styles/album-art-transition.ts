import { css } from 'lit';
import { squareArt } from './square-art';

export default css`
  app-link:not(:focus) album-art {
    view-transition-name: none !important;
  }
  @container style(--art-grows: page) {
    app-link:focus album-art {
      ${squareArt}
    }
  }
`;
