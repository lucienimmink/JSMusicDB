import '@lit-labs/virtualizer';
import { html, nothing, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';
import { albumsIcon } from '../icons/albums';
import { artistsIcon } from '../icons/artists';
import { heartIcon, lovedHeartIcon } from '../icons/heart';
import { nextIcon } from '../icons/next';
import { pauseIcon } from '../icons/pause';
import { playIcon } from '../icons/play';
import { playlistsIcon } from '../icons/playlists';
import { previousIcon } from '../icons/previous';
import { randomIcon } from '../icons/random';
import { timesIcon } from '../icons/times';
import { renderSeekBar } from '../player/seek-bar';
import {
  discsOf,
  numbersTracks,
  renderTrackInList,
} from '../track/track-in-list-view';
import './../track/track.js';
import './now-playing-menu';
import '../plugins/plugin-actions';
import '../plugins/plugin-overlay';
import '../plugins/plugin-overlay-buttons';
import '../drop/upload-action';
import type { Track } from '../musicdb';
import { localArtUrl } from '../../utils/drop/art';
import type { Playlist } from '../../utils/player';
import {
  renderControlledFrom,
  renderDroppedChip,
  renderFollowing,
  renderPlayingOn,
  renderTrackLinks,
} from '../player/player-view';
import { swipe, type SwipeRecognizer } from '../../utils/swipe';
import { formatClock } from '../../utils/time';
import { renderArtFade, renderTitles } from '../player/track-change-view';
import type { TrackChange } from '../../utils/track-change';
import { artistName } from '../../utils/album-info';
import type { AudioTap } from '../../utils/audio-tap';

interface NowPlayingViewModel {
  change: TrackChange;
  /** The art fades in: the track came from elsewhere, not from beside it. */
  artFades: boolean;
  track: Track | null;
  previousTrack: Track | undefined;
  nextTrack: Track | undefined;
  playlistProgress: number | undefined;
  artOffset: number | undefined;
  hasVisualizer: boolean;
  smallArt: boolean;
  /** The chosen visualizer's key. */
  visualizer: string;
  audioSource: AudioTap | undefined;
  isPlaylistShown: boolean;
  /** The playlist is a sheet over the page, which has to wait behind it. */
  isSheetOpen: boolean;
  hasError: boolean;
  playlist: Playlist | null;
  isShuffled: boolean;
  /** The device on the network it plays on, by name. */
  playingOn: string | undefined;
  /** The device that plays on this one ('' without a name); undefined while none does. */
  controlledBy: string | undefined;
  onTakeOver: () => void;
  /** The device this one follows, by name. */
  followingName: string | undefined;
  onStopFollowing: () => void;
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
  onTogglePlaylist: () => void;
  onPlaylistKeydown: (event: KeyboardEvent) => void;
  onToggleLoved: () => void;
  onToggleShuffle: () => void;
  onSetPlaylist: (track: Track) => void;
}

const renderBackdrop = (track: Track, classes: string) =>
  html`<div class="backdrop ${classes}">
    <album-art
      objectFit="cover"
      static
      transparent
      no-lazy
      .album=${track.album.name}
      .artist=${artistName(track.album.artist)}
      .mbid=${track.album.mbid}
      .albumKey=${track.album.key}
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

/** Enter and Space activate art that acts as a button, as they do a button. */
const onActivate = (run: () => void) => (event: KeyboardEvent) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  run();
};

const renderArt = (
  player: PlayingViewModel,
  track: Track,
  position: ArtPosition,
) => {
  const current = position === 'current';
  /* The pause symbol over the art asks for a click to play on; otherwise that
     opens the large art. */
  const paused = current && track.isPaused;
  const label = paused ? 'Play' : 'Show large album art';
  const activate = paused ? player.onTogglePlayPause : player.onOpenModal;
  return html`<div
    class="${position}-album-art album-art ${
      current && player.artFades ? 'fade-in' : ''
    }"
  >
    <album-art
      objectFit="contain"
      transparent
      no-lazy
      .album=${track.album.name}
      .artist=${artistName(track.album.artist)}
      .mbid=${track.album.mbid}
      .albumKey=${track.album.key}
      .src=${localArtUrl(track)}
      class=${paused ? 'paused' : nothing}
      part=${current ? 'np-art' : nothing}
      role=${current ? 'button' : nothing}
      tabindex=${current ? '0' : nothing}
      aria-label=${current ? label : nothing}
      title=${current ? label : nothing}
      @click=${activate}
      @keydown=${onActivate(activate)}
    ></album-art>
    ${
      current
        ? html`<dialog @cancel=${player.onCancelModal}>
            <album-art
              part="np-art"
              .album=${player.track.album.name}
              .artist=${artistName(player.track.album.artist)}
              .mbid=${player.track.album.mbid}
              .albumKey=${player.track.album.key}
              .src=${localArtUrl(player.track)}
              dimension="${player.modalDimension}"
              visible="true"
              role="button"
              tabindex="0"
              aria-label="Close large album art"
              title="Close large album art"
              @click=${player.onCloseModal}
              @keydown=${onActivate(player.onCloseModal)}
            ></album-art>
          </dialog>`
        : nothing
    }
  </div>`;
};

const titlesOf =
  ({
    playingOn,
    controlledBy,
    onTakeOver,
    followingName,
    onStopFollowing,
  }: NowPlayingViewModel) =>
  (track: Track, leaves: boolean) =>
    html`<h4 part=${leaves ? nothing : 'np-title'}>
        ${track.title} ${renderDroppedChip(track)} ${renderPlayingOn(playingOn)}
        ${renderControlledFrom(controlledBy, onTakeOver)}
        ${renderFollowing(followingName, onStopFollowing)}
      </h4>
      <h5 part=${leaves ? nothing : 'np-artist'}>
        ${renderTrackLinks(track)}
      </h5>`;

const renderFloatingText = (player: NowPlayingViewModel, track: Track) => html`
  <div
    class="floating-text-details frosted-glass stack"
    part=${player.smallArt ? 'np-panel' : nothing}
  >
    ${renderTitles(player.change, track, titlesOf(player))}
  </div>
`;

const renderTimeControls = (player: PlayingViewModel) => html`
  <div class="time-controls">
    <span class="time start"
      >${formatClock(player.track.position ?? 0, player.track.duration)}</span
    >
    ${renderSeekBar({ track: player.track, onSeek: player.onSeek, place: 'np' })}
    <span class="time stop">${formatClock(player.track.duration)}</span>
  </div>
`;

const renderTextDetails = (player: NowPlayingViewModel, track: Track) => html`
  <div class="text-details stack">
    ${renderTitles(player.change, track, titlesOf(player))}
  </div>
`;

const renderMainControls = (player: PlayingViewModel) => html`
  <div class="controls">
    <button
      class="btn step"
      part="np-previous"
      @click=${player.onPrevious}
      aria-label="Previous track"
      title="Previous track"
    >
      ${previousIcon}
    </button>
    <button
      class="btn play"
      part="np-play"
      @click=${player.onTogglePlayPause}
      aria-label=${player.track.isPlaying ? 'Pause' : 'Play'}
      title=${player.track.isPlaying ? 'Pause' : 'Play'}
    >
      ${player.track.isPlaying ? pauseIcon : playIcon}
    </button>
    <button
      class="btn step"
      part="np-next"
      @click=${player.onNext}
      aria-label="Next track"
      title="Next track"
    >
      ${nextIcon}
    </button>
  </div>
`;

const renderMetaControls = (player: PlayingViewModel) => html`
  <div class="controls controls-meta">
    <button
      class="btn ${player.track.isLoved ? 'active' : ''}"
      @click=${player.onToggleLoved}
      aria-label=${player.track.isLoved ? 'Unlove track' : 'Love track'}
      title=${player.track.isLoved ? 'Unlove track' : 'Love track'}
    >
      ${player.track.isLoved ? lovedHeartIcon : heartIcon}
    </button>
    <button
      class="btn ${player.isShuffled ? 'active' : ''}"
      @click=${player.onToggleShuffle}
      aria-label="Shuffle"
      aria-pressed=${String(player.isShuffled)}
      title="Shuffle"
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
    <play-on-menu data-swipe-ignore .track=${player.track}></play-on-menu>
    <plugin-overlay-buttons></plugin-overlay-buttons>
    <plugin-actions></plugin-actions>
    <button
      class="btn playlist-button ${player.isPlaylistShown ? 'active' : ''}"
      @click=${player.onTogglePlaylist}
      aria-label="Playlist"
      aria-pressed=${String(player.isPlaylistShown)}
      title="Playlist"
    >
      ${playlistsIcon}
    </button>
    <now-playing-menu
      data-swipe-ignore
      .loved=${!!player.track.isLoved}
      .shuffled=${player.isShuffled}
      .playlist=${player.playlist}
      .track=${player.track}
      .onPrevious=${player.onPrevious}
      .onNext=${player.onNext}
      .onToggleLoved=${player.onToggleLoved}
      .onToggleShuffle=${player.onToggleShuffle}
    ></now-playing-menu>
  </div>
`;

const renderStage = (player: PlayingViewModel) => html`
  <div class="stage" ?inert=${player.isSheetOpen}>
    <div
      class="image-wrapper ${
        player.artOffset === undefined ? '' : 'art-moving'
      }"
      style=${styleMap(
        player.artOffset === undefined
          ? {}
          : { '--art-offset': `${player.artOffset}px` },
      )}
      ${swipe(player.artSwipe)}
    >
      ${
        player.hasVisualizer
          ? html`<plugin-visualizer
              .choice=${player.visualizer}
              .source=${player.audioSource}
            ></plugin-visualizer>`
          : nothing
      }
      ${renderArtStrip(player)} ${renderFloatingText(player, player.track)}
      <plugin-overlay data-swipe-ignore></plugin-overlay>
      <plugin-overlay on-top data-swipe-ignore></plugin-overlay>
    </div>
    ${
      player.hasError
        ? html`<div class="error">Error loading music data</div>`
        : html`<div
            class="controls-wrapper"
            part=${player.smallArt ? 'np-controls' : nothing}
            ${swipe(player.controlsSwipe)}
          >
            <button
              class="playlist-handle"
              tabindex="-1"
              aria-hidden="true"
              @click=${player.onTogglePlaylist}
            ></button>
            ${renderTimeControls(player)}
            <div class="details-wrapper">
              ${renderTextDetails(player, player.track)}
              ${renderMainControls(player)} ${renderMetaControls(player)}
            </div>
          </div>`
    }
  </div>
`;

/**
 * Over the page: a panel at its end on wide windows, and a bottom sheet on
 * others. One element for both: the styles tell them apart.
 */
const renderPlaylist = ({
  playlist,
  controlsSwipe,
  onSetPlaylist,
  onTogglePlaylist,
  onPlaylistKeydown,
}: PlayingViewModel) => html`
  <div
    class="playlist-backdrop"
    @click=${onTogglePlaylist}
    ${swipe(controlsSwipe)}
  ></div>
  <aside
    class="playlist-pane undershoot"
    aria-label="Playlist"
    @keydown=${onPlaylistKeydown}
  >
    <button
      class="sheet-handle"
      aria-label="Close playlist"
      @click=${onTogglePlaylist}
      ${swipe(controlsSwipe)}
    ></button>
    <div class="pane-header">
      <h3>Playlist</h3>
      <button
        class="pane-close"
        aria-label="Close playlist"
        title="Close playlist"
        @click=${onTogglePlaylist}
      >
        ${timesIcon}
      </button>
    </div>
    <div class="playlist">
      ${playlist ? renderPlaylistTracks(playlist, onSetPlaylist) : nothing}
    </div>
  </aside>
`;

/** The rows; an album with more discs has a heading for each, so that its rows need only the number. */
const renderPlaylistTracks = (
  playlist: Playlist,
  onClick: NowPlayingViewModel['onSetPlaylist'],
) => {
  const discs = discsOf(playlist);
  const numbered = numbersTracks(playlist);
  const rows = (tracks: Track[]) =>
    html`<div class="track-list">
      ${tracks.map((track, index) =>
        renderTrackInList(
          track,
          playlist.type,
          onClick,
          undefined,
          !discs,
          numbered,
          index,
        ),
      )}
    </div>`;
  if (!discs) return rows(playlist.tracks);
  return discs.map(
    ([disc, tracks]) =>
      html`<h4 class="disc-title">Disc ${disc}</h4>
        ${rows(tracks)}`,
  );
};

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
        player.isPlaylistShown ? 'playlist-shown ' : ''
      } ${player.playlistProgress === undefined ? '' : 'dragging-playlist'}"
      style=${styleMap(
        player.playlistProgress === undefined
          ? {}
          : { '--playlist-progress': String(player.playlistProgress) },
      )}
    >
      ${renderArtFade(player.change, player.track, renderBackdrop)}
      ${renderStage(player)} ${renderPlaylist(player)}
    </div>
  `;
};
