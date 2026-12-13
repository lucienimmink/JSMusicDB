import { html, nothing, type TemplateResult } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { styleMap } from 'lit/directives/style-map.js';
import { heartIcon, lovedHeartIcon } from '../icons/heart';
import { nextIcon } from '../icons/next';
import { pauseIcon } from '../icons/pause';
import { playIcon } from '../icons/play';
import { previousIcon } from '../icons/previous';
import { randomIcon } from '../icons/random';
import { timesIcon } from '../icons/times';
import type { Track } from '../musicdb';
import { renderDisc } from '../track/disc-view';
import { slideInClass, type SlideDirection } from '../../utils/animations';

interface PlayerViewModel {
  titleKey: number;
  titleDirection: SlideDirection;
  audioGeneration: number;
  track: Track | null;
  isPlaying: boolean;
  isLoved: boolean;
  isShuffled: boolean;
  hasErrorWhilePlaying: boolean;
  onEnded: () => void;
  onTimeUpdate: () => void;
  onPlay: () => void;
  onPause: () => void;
  onProgress: () => void;
  onWaiting: () => void;
  onError: () => void;
  onCanPlay: () => void;
  onPlaying: () => void;
  onLoadStart: () => void;
  onSeek: (event: Event) => void;
  onSeekHover: (event: PointerEvent) => void;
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
      class="btn"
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
      class="btn"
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

const renderDetails = (
  { titleKey, titleDirection }: PlayerViewModel,
  track: Track,
) => html`
  <div class="details">
    ${keyed(
      titleKey,
      html`<h4 class=${slideInClass(titleKey, titleDirection)}>
          <span>${track.title}</span>
        </h4>
        <h5 class=${slideInClass(titleKey, titleDirection)}>
          <app-link
            inline
            href="/letter/${track.album.artist.letter.escapedLetter}/artist/${track.album.artist.escapedName}"
          >
            ${track.trackArtist}
          </app-link>
          <span class="album-details">
            <span class="muted">&bull;</span>
            <app-link
              inline
              href="/letter/${track.album.artist.letter.escapedLetter}/artist/${track.album.artist.escapedName}/album/${track.album.escapedName}"
            >
              ${track.album.name}
            </app-link>
            ${renderDisc(track)}
          </span>
        </h5>`,
    )}
  </div>
`;

const renderArt = (player: PlayerViewModel, track: Track) => html`
  <app-link href="/playing" class="art">
    <album-art
      @art=${player.onArt}
      artist=${track.album.artist.albumArtist || track.album.artist.name}
      album=${track.album.name}
      mbid="${track.album.mbid}"
      dimension="96"
      static
      part="player-art"
    ></album-art>
  </app-link>
`;

const renderProgressBar = (player: PlayerViewModel, track: Track) => html`
  <div
    class="progress"
    @click=${player.onSeek}
    @pointermove=${player.onSeekHover}
  >
    <div class="track">
      <div
        class="progress-bar progress-buffered-bar"
        style=${styleMap({
          '--progress-perc': (track.buffered.end / track.duration) * 100 + '%',
        })}
      ></div>
      <div
        class="progress-bar ${player.isPlaying ? '' : 'paused'}"
        style=${styleMap({
          '--progress-perc': (track.position / track.duration) * 100 + '%',
        })}
      ></div>
    </div>
  </div>
`;

const renderAudioTag = (player: PlayerViewModel) =>
  keyed(
    player.audioGeneration,
    html`<audio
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
      @loadstart=${player.onLoadStart}
    ></audio>`,
  );

export const renderPlayer = (player: PlayerViewModel): TemplateResult => html`
  ${renderAudioTag(player)}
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
