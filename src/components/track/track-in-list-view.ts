import { html } from 'lit';
import type { Track } from '../musicdb';

export const renderTrackInList = (
  track: Track,
  type: string,
  onClick: (track: Track) => void,
  playcount?: number,
  showDisc = true,
) =>
  html`<track-in-list
    .track=${track}
    type=${type}
    .playcount=${playcount}
    .showDisc=${showDisc}
    ?showAlbum=${true}
    @click=${() => onClick(track)}
  ></track-in-list>`;
