import { html, nothing, type TemplateResult } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { heartIcon, lovedHeartIcon } from '../icons/heart';
import { nextIcon } from '../icons/next';
import { pauseIcon } from '../icons/pause';
import { playIcon } from '../icons/play';
import { previousIcon } from '../icons/previous';
import { randomIcon } from '../icons/random';
import { timesIcon } from '../icons/times';
import type { Track } from '../musicdb';
import { hasCollectionAlbum, isLocalTrack } from '../musicdb/local';
import { localArtUrl } from '../../utils/drop/art';
import { renderDisc } from '../track/disc-view';
import '../now-playing/now-playing-menu';
import '../plugins/plugin-overlay-buttons';
import { renderSeekBar } from './seek-bar';
import { slideInClass, type SlideDirection } from '../../utils/animations';
import { artistName } from '../../utils/album-info';
import type { Playlist } from '../../utils/player';

interface PlayerViewModel {
  titleKey: number;
  titleDirection: SlideDirection;
  audioGeneration: number;
  track: Track | null;
  playlist: Playlist | undefined;
  isPlaying: boolean;
  isLoved: boolean;
  isShuffled: boolean;
  hasErrorWhilePlaying: boolean;
  /* events of the audio: the player tells its elements apart */
  onEnded: (event: Event) => void;
  onTimeUpdate: (event: Event) => void;
  onPlay: (event: Event) => void;
  onPause: (event: Event) => void;
  onProgress: (event: Event) => void;
  onWaiting: (event: Event) => void;
  onError: (event: Event) => void;
  onCanPlay: (event: Event) => void;
  onPlaying: (event: Event) => void;
  /** The audio changed its rate: a segment's end moves. */
  onClockChange: (event: Event) => void;
  onSeeked: (event: Event) => void;
  onLoadStart: (event: Event) => void;
  onSeek: (seconds: number) => void;
  onPrevious: () => void;
  onTogglePlayPause: () => void;
  onNext: () => void;
  onToggleLoved: () => void;
  onToggleShuffled: () => void;
  onClose: () => void;
  onArt: (event: CustomEvent) => void;
}

const renderControls = (player: PlayerViewModel) => html`
  <div class="controls">
    <button
      class="btn lg-up"
      @click=${player.onPrevious}
      aria-label="previous track"
      title="previous track"
    >
      ${previousIcon}
    </button>
    <button
      class="btn play"
      @click=${player.onTogglePlayPause}
      aria-label="${player.isPlaying ? 'pause' : 'play'} track"
      title="${player.isPlaying ? 'pause' : 'play'} track"
    >
      ${player.isPlaying ? pauseIcon : playIcon}
    </button>
    <button
      class="btn lg-up"
      @click=${player.onNext}
      aria-label="next track"
      title="next track"
    >
      ${nextIcon}
    </button>
    <button
      class="btn lg-up ${player.isLoved ? 'active' : ''}"
      @click=${player.onToggleLoved}
      aria-label="${player.isLoved ? 'un' : ''}love track"
      title="${player.isLoved ? 'un' : ''}love track"
    >
      ${player.isLoved ? lovedHeartIcon : heartIcon}
    </button>
    <button
      class="btn lg-up ${player.isShuffled ? 'active' : ''}"
      @click=${player.onToggleShuffled}
      aria-label="${player.isShuffled ? 'un' : ''}shuffle playlist"
      title="${player.isShuffled ? 'un' : ''}shuffle playlist"
    >
      ${randomIcon}
    </button>
    <plugin-overlay-buttons player></plugin-overlay-buttons>
    <now-playing-menu
      player
      .loved=${player.isLoved}
      .shuffled=${player.isShuffled}
      .playlist=${player.playlist}
      .onPrevious=${player.onPrevious}
      .onNext=${player.onNext}
      .onToggleLoved=${player.onToggleLoved}
      .onToggleShuffle=${player.onToggleShuffled}
    ></now-playing-menu>
  </div>
`;

/** Stops playing and puts the player away; shown even after an error. */
const renderClose = (player: PlayerViewModel) => html`
  <div class="controls close">
    <button
      class="btn"
      @click=${player.onClose}
      aria-label="stop and close the player"
      title="stop and close the player"
    >
      ${timesIcon}
    </button>
  </div>
`;

/**
 * The audio comes from a dropped file: always said, so the user knows
 * where it comes from, also when the track is in the collection.
 */
export const renderDroppedChip = (track: Track) =>
  isLocalTrack(track)
    ? html`<span class="tag dropped-chip" title="Plays the file you dropped"
        >Dropped file</span
      >`
    : nothing;

/** A link to the artist and the album, when the track has album pages. */
export const renderTrackLinks = (track: Track, disc: unknown = nothing) => {
  if (!hasCollectionAlbum(track)) {
    return html`<span>${track.trackArtist}</span>
      <span class="album-details">
        <span class="muted">&bull;</span>
        <span>${track.album?.name}</span>
        ${disc}
      </span>`;
  }
  const artist = `/letter/${track.album.artist.letter.escapedLetter}/artist/${track.album.artist.escapedName}`;
  return html`<app-link inline href=${artist}> ${track.trackArtist} </app-link>
    <span class="album-details">
      <span class="muted">&bull;</span>
      <app-link inline href="${artist}/album/${track.album.escapedName}">
        ${track.album.name}
      </app-link>
      ${disc}
    </span>`;
};

const renderDetails = (
  { titleKey, titleDirection }: PlayerViewModel,
  track: Track,
) => html`
  <div class="details">
    ${keyed(
      titleKey,
      html`<h4 class=${slideInClass(titleKey, titleDirection)}>
          <span>${track.title}</span>
          ${renderDroppedChip(track)}
        </h4>
        <h5 class=${slideInClass(titleKey, titleDirection)}>
          ${renderTrackLinks(track, renderDisc(track))}
        </h5>`,
    )}
  </div>
`;

const renderArt = (player: PlayerViewModel, track: Track) => html`
  <app-link href="/playing" class="art">
    <album-art
      @art=${player.onArt}
      artist=${artistName(track.album.artist)}
      album=${track.album.name}
      mbid="${track.album.mbid}"
      .src=${localArtUrl(track)}
      dimension="96"
      static
      part="player-art"
    ></album-art>
  </app-link>
`;

const renderProgressBar = (player: PlayerViewModel, track: Track) =>
  renderSeekBar({ track, onSeek: player.onSeek });

/**
 * Two audio elements: one plays, and the other loads the next track, to
 * follow without a pause. Both are new in a new audio graph.
 */
const renderAudioTags = (player: PlayerViewModel) =>
  keyed(
    player.audioGeneration,
    html`${[0, 1].map(deck => renderAudioTag(player, deck))}`,
  );

const renderAudioTag = (player: PlayerViewModel, deck: number) =>
  html`<audio
    data-deck=${deck}
    @ended=${player.onEnded}
    @timeupdate=${player.onTimeUpdate}
    @play=${player.onPlay}
    @pause=${player.onPause}
    @progress=${player.onProgress}
    @waiting=${player.onWaiting}
    @stalled=${player.onWaiting}
    @error=${player.onError}
    @canplay=${player.onCanPlay}
    @playing=${player.onPlaying}
    @seeked=${player.onSeeked}
    @ratechange=${player.onClockChange}
    @loadstart=${player.onLoadStart}
  ></audio>`;

export const renderPlayer = (player: PlayerViewModel): TemplateResult => html`
  ${renderAudioTags(player)}
  ${
    player.track
      ? html`
          <div class="player">
            ${renderArt(player, player.track)}
            <div class="main">
              ${renderProgressBar(player, player.track)}
              <div class="row">
                ${
                  player.hasErrorWhilePlaying
                    ? html`<div class="error">Error loading music data</div>`
                    : html`${renderDetails(player, player.track)}
                      ${renderControls(player)}`
                }
                ${renderClose(player)}
              </div>
            </div>
          </div>
        `
      : nothing
  }
`;
