import { css } from 'lit';

/*
 * For album art that links to an album page and is exported as the
 * album-art part: view-transitions.css names every such part album-art, so
 * the art grows into the album page's hero art. Only the clicked one may
 * keep the name (two elements with one name cancel the transition); a
 * clicked link has focus. !important lets this shadow rule beat the
 * document's ::part rule.
 */
export default css`
  app-link:not(:focus) album-art {
    view-transition-name: none !important;
  }
`;
