import timespan from '@addasoft/timespan';
import '@lit-labs/virtualizer';
import { html, nothing, type TemplateResult } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';
import { albumsIcon } from '../icons/albums';
import { artistsIcon } from '../icons/artists';
import { chevronDownIcon } from '../icons/chevron-down';
import { chevronUpIcon } from '../icons/chevron-up';
import { heartIcon, lovedHeartIcon } from '../icons/heart';
import { nextIcon } from '../icons/next';
import { pauseIcon } from '../icons/pause';
import { playIcon } from '../icons/play';
import { playlistsIcon } from '../icons/playlists';
import { previousIcon } from '../icons/previous';
import { randomIcon } from '../icons/random';
import { renderTrackInList } from '../track/track-in-list-view';
import './../track/track.js';
import type { Track } from '../musicdb';
import type { Playlist } from '../../utils/player';

interface NowPlayingViewModel {
  track: Track | null;
  previousTrack: Track | null;
  nextTrack: Track | null;
  hasCanvas: boolean;
  smallArt: boolean;
  classicVis: boolean;
  isBottomShown: boolean;
  hasError: boolean;
  playlist: Playlist | null;
  isShuffled: boolean;
  onTouchStart: (event: TouchEvent) => void;
  onTouchEnd: (event: TouchEvent) => void;
  onTouchEndControls: (event: TouchEvent) => void;
  onSeek: (event: MouseEvent) => void;
  onOpenModal: () => void;
  onCloseModal: () => void;
  modalDimension: number;
  onPrevious: () => void;
  onTogglePlayPause: () => void;
  onNext: () => void;
  onToggleView: () => void;
  onToggleLoved: () => void;
  onToggleShuffle: () => void;
  onSetPlaylist: (track: Track) => void;
}

const hasMoreDiscs = (track: Track) =>
  Object.keys(track.album.discs).length > 1;

const renderBackdrop = (track: Track) =>
  html`<div class="backdrop">
    <album-art
      objectFit="cover"
      transparent
      no-lazy
      static
      .album=${track.album.name}
      .artist=${track.album.artist.albumArtist || track.album.artist.name}
    ></album-art>
  </div>`;

const renderArt = (
  player: PlayingViewModel,
  track: Track,
  position = 'current',
) =>
  html`<div class="${position}-album-art album-art">
    <album-art
      objectFit="contain"
      transparent
      static
      .album=${track.album.name}
      .artist=${track.album.artist.albumArtist || track.album.artist.name}
      .mbid=${track.album.mbid}
      @click=${player.onOpenModal}
    ></album-art>
    ${
      position === 'current'
        ? html`<dialog>
            <album-art
              .album=${player.track.album.name}
              .artist=${
                player.track.album.artist.albumArtist ||
                player.track.album.artist.name
              }
              .mbid=${player.track.album.mbid}
              dimension="${player.modalDimension}"
              visible="true"
              ?static=${true}
              @click=${player.onCloseModal}
            ></album-art>
          </dialog>`
        : nothing
    }
  </div>`;

const renderFloatingText = (track: Track) => html`
  <div class="floating-text-details">
    <h4>${track.title}</h4>
    <h5>
      <app-link
        inline
        href="/letter/${track.album.artist.letter.escapedLetter}/artist/${track.album.artist.escapedName}"
      >
        ${track.trackArtist}
      </app-link>
      <span class="muted">&bull;</span>
      <app-link
        inline
        href="/letter/${track.album.artist.letter.escapedLetter}/artist/${track.album.artist.escapedName}/album/${track.album.escapedName}"
      >
        ${track.album.name}
      </app-link>
      ${
        hasMoreDiscs(track)
          ? html`<span class="small muted">(${track.disc})</span>`
          : nothing
      }
    </h5>
  </div>
`;

const renderTimeControls = (player: PlayingViewModel) => html`
  <div class="time-controls">
    <span class="time start">${timespan(player.track.position)}</span>
    <div class="progress" @click=${player.onSeek}>
      <div
        class="progress-bar progress-buffered-bar"
        style=${styleMap({
          '--progress-perc':
            (player.track.buffered.end / player.track.duration) * 100 + '%',
        })}
      ></div>
      <div
        class="progress-bar ${player.track.isPlaying ? '' : 'paused'}"
        style=${styleMap({
          '--progress-perc':
            (player.track.position / player.track.duration) * 100 + '%',
        })}
      ></div>
    </div>
    <span class="time stop">${timespan(player.track.duration)}</span>
  </div>
`;

const renderTextDetails = (track: Track) => html`
  <div class="text-details">
    <h4>${track.title}</h4>
    <h5>
      <app-link
        inline
        href="/letter/${track.album.artist.letter.escapedLetter}/artist/${track.album.artist.escapedName}"
      >
        ${track.trackArtist}
      </app-link>
      &bull;
      <app-link
        inline
        href="/letter/${track.album.artist.letter.escapedLetter}/artist/${track.album.artist.escapedName}/album/${track.album.escapedName}"
      >
        ${track.album.name}
      </app-link>
    </h5>
  </div>
`;

const renderMainControls = (player: PlayingViewModel) => html`
  <div class="controls">
    <button class="btn" @click=${player.onPrevious} aria-label="previous track">
      ${previousIcon}
    </button>
    <button
      class="btn"
      @click=${player.onTogglePlayPause}
      aria-label="play or pause"
    >
      ${player.track.isPlaying ? pauseIcon : playIcon}
    </button>
    <button class="btn" @click=${player.onNext} aria-label="next track">
      ${nextIcon}
    </button>
    <button
      class="btn btn-toggle"
      @click=${player.onToggleView}
      aria-label="show or hide playlist"
    >
      ${player.isBottomShown ? chevronDownIcon : chevronUpIcon}
    </button>
  </div>
`;

const renderMetaControls = (player: PlayingViewModel) => html`
  <div class="controls controls-meta">
    <button
      class="btn ${player.track.isLoved ? 'active' : ''}"
      @click=${player.onToggleLoved}
      aria-label="love or unlove track"
    >
      ${player.track.isLoved ? lovedHeartIcon : heartIcon}
    </button>
    <button
      class="btn ${player.isShuffled ? 'active' : ''}"
      @click=${player.onToggleShuffle}
      aria-label="shuffle or unshuffle playlist"
    >
      ${randomIcon}
    </button>
  </div>
`;

const renderTop = (player: PlayingViewModel) => html`
  <div class="top ${player.classicVis ? 'classic-vis' : ''}">
    <div
      class="image-wrapper"
      @touchstart=${player.onTouchStart}
      @touchend=${player.onTouchEnd}
    >
      <div id="visualisation" class="${player.hasCanvas ? 'active' : ''}"></div>
      ${renderArt(player, player.previousTrack, 'previous')}
      ${renderArt(player, player.track)} ${renderFloatingText(player.track)}
      ${renderArt(player, player.nextTrack, 'next')}
    </div>
    ${
      player.hasError
        ? html`<div class="error">Error loading music data</div>`
        : html`<div
            class="controls-wrapper ${player.classicVis ? 'classic-vis' : ''}"
            @touchstart=${player.onTouchStart}
            @touchend=${player.onTouchEndControls}
          >
            ${renderTimeControls(player)}
            <div class="details-wrapper">
              ${renderTextDetails(player.track)} ${renderMainControls(player)}
              ${renderMetaControls(player)}
            </div>
          </div>`
    }
  </div>
`;

const renderBottom = ({ playlist, onSetPlaylist }: PlayingViewModel) => html`
  <div class="bottom">
    <div class="playlist">
      ${playlist?.tracks.map(track =>
        renderTrackInList(track, playlist.type, onSetPlaylist),
      )}
    </div>
  </div>
`;

const renderNothingPlaying = () => html`
  <div class="container p-1">
    <h3>Nothing is playing</h3>
    <p>
      This is where you can see what's currently playing and what is coming up
      next.
    </p>
    <p>
      Find an
      <app-link href="/artists" inline
        ><span class="icon">${artistsIcon}</span>artist</app-link
      >
      or
      <app-link href="/albums" inline
        ><span class="icon">${albumsIcon}</span>album</app-link
      >that you want to play. Or explore a
      <app-link href="/playlists/current" inline
        ><span class="icon">${playlistsIcon}</span>playlist</app-link
      >
    </p>
  </div>
`;

/** The view model once a track is loaded. */
interface PlayingViewModel extends NowPlayingViewModel {
  track: Track;
  previousTrack: Track;
  nextTrack: Track;
}
const hasTrack = (player: NowPlayingViewModel): player is PlayingViewModel =>
  !!player.track && !!player.previousTrack && !!player.nextTrack;

export const renderNowPlaying = (
  player: NowPlayingViewModel,
): TemplateResult => {
  if (!hasTrack(player)) return renderNothingPlaying();

  return html`
    <div
      class="wrapper ${player.smallArt ? 'smallArt ' : ''} ${
        player.isBottomShown ? 'bottomShown ' : ''
      }"
    >
      ${renderBackdrop(player.track)} ${renderTop(player)}
      ${renderBottom(player)}
    </div>
  `;
};
