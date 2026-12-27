import { html } from 'lit';
import type { Track } from '../musicdb';
import type { Playlist } from '../../utils/player';

/**
 * Whether a playlist's rows show track numbers: an album's, and a dropped
 * playlist's when its tracks are all one album, as a folder or cue sheet is.
 */
export const numbersTracks = (playlist: Pick<Playlist, 'type' | 'album'>) =>
  playlist.type === 'album' ||
  (playlist.type === 'dropped' && !!playlist.album);

export const renderTrackInList = (
  track: Track,
  type: string,
  onClick: (track: Track) => void,
  playcount?: number,
  showDisc = true,
  numbered = type === 'album',
  index = 0,
) =>
  html`<track-in-list
    .track=${track}
    type=${type}
    .playcount=${playcount}
    .showDisc=${showDisc}
    .numbered=${numbered}
    ?showAlbum=${true}
    ?striped=${index % 2 === 1}
    @click=${() => onClick(track)}
  ></track-in-list>`;
