import { html } from 'lit';

export const renderTrackInList = (
  track: any,
  type: string,
  onClick: (track: any) => void,
) =>
  html`<track-in-list
    .track=${track}
    type=${type}
    ?showAlbum=${true}
    @click=${() => onClick(track)}
  ></track-in-list>`;
