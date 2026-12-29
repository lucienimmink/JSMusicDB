import { css } from 'lit';
import { squareArt } from './square-art';
import { focusRing } from './focus-ring';

/* A playlist that is an album: its art and details above its tracks, with a
   heading for each disc. See components/playlists/album-playlist.ts. */
export default css`
  .playlist-header {
    display: flex;
    align-items: center;
    gap: 1.5rem;
    min-width: 0;
    h2 {
      margin: 0;
      font-size: 1.5rem;
      font-weight: var(--title-weight);
    }
    p {
      margin: 0;
    }
    h2,
    p {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .details {
      display: grid;
      gap: 0.25rem;
      min-width: 0;
    }
    replaygain-action::part(button) {
      justify-self: start;
      margin-top: 0.5rem;
    }
    album-art {
      flex: none;
      width: 128px;
      height: 128px;
      border-radius: var(--radius-medium);
      overflow: hidden;
      box-shadow: var(--card-shadow);
      cursor: pointer;
      &:focus-visible {
        ${focusRing}
      }
      /* the large art in the overlay takes over its transition name */
      &:has(~ album-art-overlay[open]) {
        view-transition-name: none !important;
      }
    }
  }
  .disc {
    display: grid;
    gap: 0.5rem;
  }
  .disc-title {
    margin: 0;
    padding-inline: 0.125rem;
    font-size: 1rem;
    font-weight: var(--strong-weight);
  }
  @container style(--art-grows: page) {
    album-art:not(:has(~ album-art-overlay[open])) {
      ${squareArt}
    }
  }
`;
