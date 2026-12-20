import '@lit-labs/virtualizer';
import { html, nothing, type TemplateResult } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { repeat } from 'lit/directives/repeat.js';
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
import { renderSeekBar } from '../player/seek-bar';
import { numbersTracks, renderTrackInList } from '../track/track-in-list-view';
import './../track/track.js';
import './now-playing-menu';
import '../plugins/plugin-actions';
import '../plugins/plugin-overlay';
import '../plugins/plugin-overlay-buttons';
import '../drop/upload-action';
import type { Track } from '../musicdb';
import type { VisualStyle } from '../../utils/settings';
import { localArtUrl } from '../../utils/drop/art';
import type { Playlist } from '../../utils/player';
import { renderDroppedChip, renderTrackLinks } from '../player/player-view';
import { swipe, type SwipeRecognizer } from '../../utils/swipe';
import { formatClock } from '../../utils/time';
import {
  fadeInClass,
  slideInClass,
  type SlideDirection,
} from '../../utils/animations';
import { artistName } from '../../utils/album-info';

interface NowPlayingViewModel {
  titleKey: number;
  titleDirection: SlideDirection;
  artFadeKey: number;
  track: Track | null;
  previousTrack: Track | undefined;
  nextTrack: Track | undefined;
  playlistProgress: number | undefined;
  artOffset: number | undefined;
  artSettling: boolean;
  hasCanvas: boolean;
  smallArt: boolean;
  visualStyle: VisualStyle;
  audioSource: MediaElementAudioSourceNode | undefined;
  isBottomShown: boolean;
  hasError: boolean;
  playlist: Playlist | null;
  isShuffled: boolean;
  artSwipe: SwipeRecognizer;
  controlsSwipe: SwipeRecognizer;
  onSeek: (seconds: number) => void;
  onOpenModal: () => void;
  onCancelModal: (event: Event) => void;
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

const renderBackdrop = (track: Track) =>
  html`<div class="backdrop">
    <album-art
      objectFit="cover"
      transparent
      no-lazy
      .album=${track.album.name}
      .artist=${artistName(track.album.artist)}
      .src=${localArtUrl(track)}
    ></album-art>
  </div>`;

type ArtPosition = 'previous' | 'current' | 'next';

const renderArtStrip = (player: PlayingViewModel) => {
  const arts: { track: Track; position: ArtPosition }[] = [
    ...(player.previousTrack
      ? [{ track: player.previousTrack, position: 'previous' as const }]
      : []),
    { track: player.track, position: 'current' },
    ...(player.nextTrack
      ? [{ track: player.nextTrack, position: 'next' as const }]
      : []),
  ];
  const ids = arts.map(({ track }) => track.id);
  const isUnique = new Set(ids).size === ids.length;
  return repeat(
    arts,
    ({ track, position }) => (isUnique ? track.id : position),
    ({ track, position }) => renderArt(player, track, position),
  );
};

const renderArt = (
  player: PlayingViewModel,
  track: Track,
  position: ArtPosition,
) =>
  html`<div
    class="${position}-album-art album-art ${
      position === 'current' ? fadeInClass(player.artFadeKey) : ''
    }"
  >
    <album-art
      objectFit="contain"
      transparent
      no-lazy
      .album=${track.album.name}
      .artist=${artistName(track.album.artist)}
      .mbid=${track.album.mbid}
      .src=${localArtUrl(track)}
      part=${position === 'current' ? 'np-art' : nothing}
      @click=${player.onOpenModal}
    ></album-art>
    ${
      position === 'current'
        ? html`<dialog @cancel=${player.onCancelModal}>
            <album-art
              part="np-art"
              .album=${player.track.album.name}
              .artist=${artistName(player.track.album.artist)}
              .mbid=${player.track.album.mbid}
              .src=${localArtUrl(player.track)}
              dimension="${player.modalDimension}"
              visible="true"
              @click=${player.onCloseModal}
            ></album-art>
          </dialog>`
        : nothing
    }
  </div>`;

const renderFloatingText = (
  { titleKey, titleDirection }: NowPlayingViewModel,
  track: Track,
) => html`
  <div class="floating-text-details frosted-glass">
    ${keyed(
      titleKey,
      html`<h4 class=${slideInClass(titleKey, titleDirection)}>
          ${track.title} ${renderDroppedChip(track)}
        </h4>
        <h5 class=${slideInClass(titleKey, titleDirection)}>
          ${renderTrackLinks(track)}
        </h5>`,
    )}
  </div>
`;

const renderTimeControls = (player: PlayingViewModel) => html`
  <div class="time-controls">
    <span class="time start"
      >${formatClock(player.track.position, player.track.duration)}</span
    >
    ${renderSeekBar({ track: player.track, onSeek: player.onSeek })}
    <span class="time stop">${formatClock(player.track.duration)}</span>
  </div>
`;

const renderTextDetails = (
  { titleKey, titleDirection }: NowPlayingViewModel,
  track: Track,
) => html`
  <div class="text-details">
    ${keyed(
      titleKey,
      html`<h4 class=${slideInClass(titleKey, titleDirection)}>
          ${track.title} ${renderDroppedChip(track)}
        </h4>
        <h5 class=${slideInClass(titleKey, titleDirection)}>
          ${renderTrackLinks(track)}
        </h5>`,
    )}
  </div>
`;

const renderMainControls = (player: PlayingViewModel) => html`
  <div class="controls">
    <button class="btn" @click=${player.onPrevious} aria-label="previous track">
      ${previousIcon}
    </button>
    <button
      class="btn play"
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
    ${
      player.playlist?.type === 'dropped'
        ? html`<upload-action
            compact
            .playlist=${player.playlist}
          ></upload-action>`
        : nothing
    }
    <plugin-overlay-buttons></plugin-overlay-buttons>
    <plugin-actions></plugin-actions>
    <now-playing-menu
      data-swipe-ignore
      .loved=${!!player.track.isLoved}
      .shuffled=${player.isShuffled}
      .playlist=${player.playlist}
      .onPrevious=${player.onPrevious}
      .onNext=${player.onNext}
      .onToggleLoved=${player.onToggleLoved}
      .onToggleShuffle=${player.onToggleShuffle}
    ></now-playing-menu>
  </div>
`;

/** The page loads the element of the style (loadVisualisation): until then
 * it is empty. */
const renderVisualisation = ({
  visualStyle,
  audioSource,
}: PlayingViewModel) => {
  switch (visualStyle) {
    case 'vu':
    case 'vu-classic':
      return html`<vu-meters
        class="visualisation"
        look=${visualStyle === 'vu' ? 'modern' : 'classic'}
        .source=${audioSource}
      ></vu-meters>`;
    default:
      return html`<spectrum-analyser
        class="visualisation"
        look=${visualStyle === 'led' ? 'led' : 'bars'}
        .source=${audioSource}
      ></spectrum-analyser>`;
  }
};

const renderTop = (player: PlayingViewModel) => html`
  <div class="top ${player.visualStyle === 'led' ? 'classic-vis' : ''}">
    <div
      class="image-wrapper ${
        player.artOffset === undefined
          ? ''
          : player.artSettling
            ? 'art-settling'
            : 'art-moving'
      }"
      style=${styleMap(
        player.artOffset === undefined
          ? {}
          : { '--art-offset': `${player.artOffset}px` },
      )}
      ${swipe(player.artSwipe)}
    >
      ${player.hasCanvas ? renderVisualisation(player) : nothing}
      ${renderArtStrip(player)} ${renderFloatingText(player, player.track)}
      <plugin-overlay data-swipe-ignore></plugin-overlay>
    </div>
    ${
      player.hasError
        ? html`<div class="error">Error loading music data</div>`
        : html`<div
            class="controls-wrapper ${player.visualStyle === 'led' ? 'classic-vis' : ''}"
            ${swipe(player.controlsSwipe)}
          >
            ${renderTimeControls(player)}
            <div class="details-wrapper">
              ${renderTextDetails(player, player.track)}
              ${renderMainControls(player)} ${renderMetaControls(player)}
            </div>
          </div>`
    }
  </div>
`;

const renderBottom = ({ playlist, onSetPlaylist }: PlayingViewModel) => html`
  <div class="bottom undershoot">
    <div class="playlist">
      <div class="track-list">
        ${playlist?.tracks.map(track =>
          renderTrackInList(
            track,
            playlist.type,
            onSetPlaylist,
            undefined,
            false,
            numbersTracks(playlist),
          ),
        )}
      </div>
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

interface PlayingViewModel extends NowPlayingViewModel {
  track: Track;
}
const hasTrack = (player: NowPlayingViewModel): player is PlayingViewModel =>
  !!player.track;

export const renderNowPlaying = (
  player: NowPlayingViewModel,
): TemplateResult => {
  if (!hasTrack(player)) return renderNothingPlaying();

  return html`
    <div
      class="wrapper ${player.smallArt ? 'smallArt ' : ''} ${
        player.isBottomShown ? 'bottomShown ' : ''
      } ${player.playlistProgress === undefined ? '' : 'dragging-playlist'}"
      style=${styleMap(
        player.playlistProgress === undefined
          ? {}
          : { '--playlist-progress': String(player.playlistProgress) },
      )}
    >
      ${renderBackdrop(player.track)} ${renderTop(player)}
      ${renderBottom(player)}
    </div>
  `;
};
