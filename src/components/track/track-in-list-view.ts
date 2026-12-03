import { html } from 'lit';
import type { Track } from '../musicdb';

export const renderTrackInList = (
  track: Track,
  type: string,
  onClick: (track: Track) => void,
) =>
  html`<track-in-list
    .track=${track}
    type=${type}
    ?showAlbum=${true}
    @click=${() => onClick(track)}
  ></track-in-list>`;
