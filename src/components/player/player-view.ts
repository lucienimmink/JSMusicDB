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
import '../plugins/plugin-actions';
import '../plugins/plugin-overlay-buttons';
import { renderSeekBar } from './seek-bar';
import type { TrackChange } from '../../utils/track-change';
import { renderArtFade, renderTitles } from './track-change-view';
import { artistName } from '../../utils/album-info';
import type { Playlist } from '../../utils/player';

/** The bar: what plays, wherever it does, and its buttons. */
export interface PlayerBarModel {
  change: TrackChange;
  track: Track | null;
  playlist: Playlist | undefined;
  isPlaying: boolean;
  isLoved: boolean;
  isShuffled: boolean;
  hasErrorWhilePlaying: boolean;
  /** Where the music comes from or goes to, when it isn't just this device: tags. */
  where: unknown;
  /** What closing does, for its button. */
  closeLabel: string;
  onSeek: (seconds: number) => void;
  onPrevious: () => void;
  onTogglePlayPause: () => void;
  onNext: () => void;
  onToggleLoved: () => void;
  onToggleShuffled: () => void;
  onClose: () => void;
  onArt: (event: CustomEvent) => void;
}

interface PlayerViewModel extends Omit<PlayerBarModel, 'where' | 'closeLabel'> {
  audioGeneration: number;
  /** The device on the network it plays on, by name. */
  playingOn: string | undefined;
  /** The device that plays on this one ('' without a name); undefined while none does. */
  controlledBy: string | undefined;
  /** The music plays on here as this device's own. */
  onTakeOver: () => void;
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
}

const renderControls = (player: PlayerBarModel) => html`
  <div class="controls">
    <button
      class="btn lg-up"
      part="player-previous"
      @click=${player.onPrevious}
      aria-label="Previous track"
      title="Previous track"
    >
      ${previousIcon}
    </button>
    <button
      class="btn play"
      part="player-play"
      @click=${player.onTogglePlayPause}
      aria-label=${player.isPlaying ? 'Pause' : 'Play'}
      title=${player.isPlaying ? 'Pause' : 'Play'}
    >
      ${player.isPlaying ? pauseIcon : playIcon}
    </button>
    <button
      class="btn lg-up"
      part="player-next"
      @click=${player.onNext}
      aria-label="Next track"
      title="Next track"
    >
      ${nextIcon}
    </button>
    <button
      class="btn lg-up ${player.isLoved ? 'active' : ''}"
      @click=${player.onToggleLoved}
      aria-label=${player.isLoved ? 'Unlove track' : 'Love track'}
      title=${player.isLoved ? 'Unlove track' : 'Love track'}
    >
      ${player.isLoved ? lovedHeartIcon : heartIcon}
    </button>
    <button
      class="btn lg-up ${player.isShuffled ? 'active' : ''}"
      @click=${player.onToggleShuffled}
      aria-label="Shuffle"
      aria-pressed=${String(player.isShuffled)}
      title="Shuffle"
    >
      ${randomIcon}
    </button>
    <play-on-menu .track=${player.track}></play-on-menu>
    <plugin-overlay-buttons player></plugin-overlay-buttons>
    <plugin-actions></plugin-actions>
    <now-playing-menu
      player
      .loved=${player.isLoved}
      .shuffled=${player.isShuffled}
      .playlist=${player.playlist}
      .track=${player.track}
      .onPrevious=${player.onPrevious}
      .onNext=${player.onNext}
      .onToggleLoved=${player.onToggleLoved}
      .onToggleShuffle=${player.onToggleShuffled}
      .onClose=${player.onClose}
      .closeLabel=${player.closeLabel}
    ></now-playing-menu>
  </div>
`;

/**
 * Stops playing and puts the player away. On narrow screens it is in the
 * menu, but shown after an error, which has no menu.
 */
const renderClose = (player: PlayerBarModel) => html`
  <div class="controls close">
    <button
      class="btn"
      @click=${player.onClose}
      aria-label=${player.closeLabel}
      title=${player.closeLabel}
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
    return html`<span>${track.credit}</span>
      <span class="album-details">
        <span class="muted">&bull;</span>
        <span>${track.album?.name}</span>
        ${disc}
      </span>`;
  }
  const artist = `/letter/${track.album.artist.letter.escapedLetter}/artist/${track.album.artist.escapedName}`;
  return html`<app-link inline href=${artist}> ${track.credit} </app-link>
    <span class="album-details">
      <span class="muted">&bull;</span>
      <app-link inline href="${artist}/album/${track.album.escapedName}">
        ${track.album.name}
      </app-link>
      ${disc}
    </span>`;
};

/** It plays on a device on the network: always said, as it is not heard here. */
export const renderPlayingOn = (name: string | undefined) =>
  name
    ? html`<span class="tag playing-on" title="Plays on ${name}"
        >On ${name}</span
      >`
    : nothing;

/**
 * The device that plays on this one, with an × to take the music over: it
 * plays on here as this device's own.
 */
export const renderControlledFrom = (
  from: string | undefined,
  onTakeOver: () => void,
) => {
  if (from === undefined) return nothing;
  const name = from || 'another device';
  return html`<span class="tag controlled-from" title="Played from ${name}"
    >From ${name}<button
      class="take-over"
      title="Play here as your own"
      aria-label="Take over: play here as your own"
      @click=${onTakeOver}
    >
      ${timesIcon}
    </button></span
  >`;
};

/** The device this one follows, with an × to stop that: it plays on there. */
export const renderFollowing = (
  name: string | undefined,
  onStop: () => void,
) =>
  name === undefined
    ? nothing
    : html`<span class="tag controlled-from" title="Plays on ${name}"
        >On ${name}<button
          class="take-over"
          title="Stop following"
          aria-label="Stop following ${name}: it plays on there"
          @click=${onStop}
        >
          ${timesIcon}
        </button></span
      >`;

const renderDetails = ({ change, where }: PlayerBarModel, track: Track) => html`
  <div class="details stack">
    ${renderTitles(
      change,
      track,
      (track, leaves) =>
        html`<h4 part=${leaves ? nothing : 'player-title'}>
            <span>${track.title}</span>
            ${renderDroppedChip(track)} ${where}
          </h4>
          <h5 part=${leaves ? nothing : 'player-artist'}>
            ${renderTrackLinks(track, renderDisc(track))}
          </h5>`,
    )}
  </div>
`;

/** The size of the art, as in the styles (--player-art in lit-musicdb.ts). */
const artSize = () => (window.innerWidth < 768 ? 75 : 96);

/* no-lazy: the art of a new album has to load while the player is hidden, on
   Now playing, as the accent colour comes from it. The part is on the art that
   stays only: a view transition name may be there once. */
const renderArt = (player: PlayerBarModel, track: Track) => html`
  <app-link href="/playing" class="art">
    <div class="arts stack">
      ${renderArtFade(
        player.change,
        track,
        (track, classes, leaves) =>
          html`<album-art
            class="${classes} ${track.isPaused ? 'paused' : ''}"
            @art=${leaves ? nothing : player.onArt}
            artist=${artistName(track.album.artist)}
            album=${track.album.name}
            mbid="${track.album.mbid}"
            album-key="${track.album.key}"
            .src=${localArtUrl(track)}
            dimension=${artSize()}
            static
            no-lazy
            part=${leaves ? nothing : 'player-art'}
            aria-hidden=${leaves ? 'true' : nothing}
          ></album-art>`,
      )}
    </div>
  </app-link>
`;

const renderProgressBar = (player: PlayerBarModel, track: Track) =>
  renderSeekBar({ track, onSeek: player.onSeek, place: 'player' });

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

/** The bar without any audio: also for what plays on a device that is followed. */
export const renderPlayerBar = (player: PlayerBarModel) =>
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
    : nothing;

export const renderPlayer = (player: PlayerViewModel): TemplateResult => html`
  ${renderAudioTags(player)}
  ${renderPlayerBar({
    ...player,
    closeLabel: 'Stop and close player',
    where: html`${renderPlayingOn(player.playingOn)}
    ${renderControlledFrom(player.controlledBy, player.onTakeOver)}`,
  })}
`;
