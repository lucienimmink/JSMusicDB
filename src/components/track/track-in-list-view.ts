import { html } from 'lit';
import type { Track } from '../musicdb';
import type { Playlist } from '../../utils/player';
import { hasMoreDiscs } from './disc-view';

/** Whether these tracks are all of one album, and more than one. */
const isOneAlbum = ([first, ...others]: Track[]) =>
  !!first?.album?.key &&
  others.length > 0 &&
  others.every(({ album }) => album?.key === first.album.key);

/**
 * Whether a playlist's rows show track numbers: an album's, and a dropped
 * playlist's when its tracks are all one album, as a folder or cue sheet is.
 * One that comes from another device doesn't say that it is an album: its
 * tracks do.
 */
export const numbersTracks = (
  playlist: Pick<Playlist, 'type' | 'album' | 'tracks'>,
) =>
  playlist.type === 'album' ||
  (playlist.type === 'dropped'
    ? !!playlist.album
    : isOneAlbum(playlist.tracks));

/**
 * The tracks of an album per disc, to show under a heading for each. Undefined
 * when they need none: it is no album, has one disc, or its discs are mixed.
 */
export const discsOf = (
  playlist: Pick<Playlist, 'type' | 'album' | 'tracks'>,
): [disc: number, tracks: Track[]][] | undefined => {
  const { tracks } = playlist;
  if (!numbersTracks(playlist) || !hasMoreDiscs(tracks[0])) return undefined;
  const inOrder = tracks.every(
    ({ disc }, at) => !at || (tracks[at - 1].disc || 1) <= (disc || 1),
  );
  return inOrder
    ? [...Map.groupBy(tracks, ({ disc }) => disc || 1)]
    : undefined;
};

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
