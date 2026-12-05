import { html, nothing, type TemplateResult } from 'lit';
import { keyed } from 'lit/directives/keyed.js';
import { styleMap } from 'lit/directives/style-map.js';
import { heartIcon, lovedHeartIcon } from '../icons/heart';
import { nextIcon } from '../icons/next';
import { pauseIcon } from '../icons/pause';
import { playIcon } from '../icons/play';
import { previousIcon } from '../icons/previous';
import { randomIcon } from '../icons/random';
import type { Track } from '../musicdb';

interface PlayerViewModel {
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

const renderDetails = (track: Track) => html`
  <div class="details">
    <h4><span>${track.title}</span></h4>
    <h5>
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
        ${
          Object.keys(track.album.discs).length > 1
            ? html`<span class="small muted">(${track.disc})</span>`
            : nothing
        }
      </span>
    </h5>
  </div>
`;

const renderArt = (player: PlayerViewModel, track: Track) => html`
  <app-link href="/playing" class="art">
    <album-art
      @art=${player.onArt}
      artist=${track.album.artist.albumArtist || track.album.artist.name}
      album=${track.album.name}
      mbid="${track.album.mbid}"
      dimension="75"
      static
    ></album-art>
  </app-link>
`;

// The bar's layout height never changes: the visible track is absolutely
// positioned and grows over the page on hover. --hover-x and data-hover-time
// are set by onSeekHover; the marker and tooltip are drawn in CSS from them.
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
            ${renderProgressBar(player, player.track)}
            <div class="row">
              ${renderArt(player, player.track)}
              ${
                player.hasErrorWhilePlaying
                  ? html`<div class="error">Error loading music data</div>`
                  : html`${renderDetails(player.track)}
                    ${renderControls(player)}`
              }
            </div>
          </div>
        `
      : nothing
  }
`;
