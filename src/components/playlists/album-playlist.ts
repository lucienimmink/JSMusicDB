import { html, nothing } from 'lit';
import {
  albumArtistName,
  countOf,
  totalDuration,
} from '../../utils/album-info';
import { formatFileType } from '../../utils/file-type';
import { onActivateKey } from '../../utils/keys';
import type { Playlist } from '../../utils/player';
import { formatDuration } from '../../utils/time';
import '../album-art/album-art';
import '../album/album-art-overlay';
import type { AlbumArtOverlay } from '../album/album-art-overlay';
import musicdb from '../musicdb';
import type { Album, Track } from '../musicdb';
import '../replaygain/replaygain-action';
import '../track/track';
import {
  discsOf,
  numbersTracks,
  renderTrackInList,
} from '../track/track-in-list-view';

/*
 * A playlist that is an album, as the Playlists page and Browse both show it.
 * The styles are in styles/album-playlist.ts.
 */

/** The library's album of a playlist that is one: what is stored is a copy. */
export const albumOf = async (
  playlist: Playlist | null,
): Promise<Album | undefined> => {
  // dropped files are not in the library
  if (!playlist || playlist.type === 'dropped' || !numbersTracks(playlist))
    return undefined;
  const id = playlist.tracks[0]?.id;
  return (id && (await musicdb).tracks[id]?.album) || undefined;
};

const openOverlay = (event: Event) =>
  (event.currentTarget as HTMLElement).parentElement
    ?.querySelector<AlbumArtOverlay>('album-art-overlay')
    ?.open();
const overlayKey = (event: KeyboardEvent) =>
  onActivateKey(() => openOverlay(event))(event);

/** The album's art and details; `onReplayGain` is there with ReplayGain on. */
export const renderAlbumHeader = (album: Album, onReplayGain?: () => void) => {
  const artist = albumArtistName(album);
  return html`<header class="playlist-header">
    <album-art
      artist=${artist}
      album=${album.name}
      mbid=${album.mbid}
      album-key=${album.key}
      dimension="128"
      static
      part="album-art"
      role="button"
      tabindex="0"
      aria-label="Show the album art"
      @click=${openOverlay}
      @keydown=${overlayKey}
    ></album-art>
    <album-art-overlay
      exportparts="album-art"
      artist=${artist}
      album=${album.name}
      mbid=${album.mbid}
      album-key=${album.key}
    ></album-art-overlay>
    <div class="details">
      <h2>${album.name}</h2>
      <p>${artist}</p>
      <p class="small muted">
        ${album.year ? html`${album.year} • ` : nothing}${countOf(
          album.tracks.length,
          'track',
        )}
        • ${formatDuration(totalDuration(album.tracks))}
      </p>
      <p class="small muted technical">
        ${formatFileType(album.type)}${
          onReplayGain && album.albumGain
            ? html` • Album gain: ${album.albumGain} dB`
            : nothing
        }
      </p>
      ${
        onReplayGain
          ? html`<replaygain-action
              .album=${album}
              @replaygain=${onReplayGain}
            ></replaygain-action>`
          : nothing
      }
    </div>
  </header>`;
};

/** An album's tracks, under a heading per disc when it has more than one. */
export const renderAlbumTracks = (
  playlist: Playlist,
  onPlay: (track: Track) => void,
) => {
  const discs = discsOf(playlist);
  const rows = (tracks: Track[]) =>
    html`<div class="track-list">
      ${tracks.map((track, index) =>
        // the disc headings say which disc: the rows only number the track
        renderTrackInList(
          track,
          'album',
          onPlay,
          undefined,
          !discs,
          true,
          index,
        ),
      )}
    </div>`;
  if (!discs) return rows(playlist.tracks);
  return discs.map(
    ([disc, tracks]) =>
      html`<section class="disc">
        <h3 class="disc-title">Disc ${disc}</h3>
        ${rows(tracks)}
      </section>`,
  );
};
