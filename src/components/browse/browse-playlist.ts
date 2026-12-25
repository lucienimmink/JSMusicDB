import { LitElement, css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import smallMuted from '../../styles/small-muted';
import trackList from '../../styles/track-list';
import { formatDuration } from '../../utils/time';
import {
  albumArtistName,
  countOf,
  totalDuration,
} from '../../utils/album-info';
import { onActivateKey } from '../../utils/keys';
import {
  libraryContext,
  playerContext,
  settingsContext,
} from '../../services/contexts';
import type { PlayerTrackUpdate } from '../../services/player-service';
import { ServiceConsumer } from '../../services/service-consumer';
import {
  getCurrentPlaylist,
  setCurrentPlaylist,
  type Playlist,
} from '../../utils/player';
import { getSettingByName } from '../../utils/settings';
import musicdb from '../musicdb';
import '../album-art/album-art';
import '../album/album-art-overlay';
import type { AlbumArtOverlay } from '../album/album-art-overlay';
import '../app-link/app-link';
import '../replaygain/replaygain-action';
import '../track/track';
import { numbersTracks, renderTrackInList } from '../track/track-in-list-view';
import { followScroll } from '../../utils/follow-scroll';
import { formatFileType } from '../../utils/file-type';
import type { Album, Track } from '../musicdb';

const signature = (playlist: Playlist | null) =>
  playlist
    ? [
        playlist.name,
        playlist.tracks.length,
        playlist.tracks[0]?.id,
        playlist.tracks.at(-1)?.id,
      ].join('|')
    : '';

/** An album playlist started playing, or moved on to another album. */
export class PlayingAlbumEvent extends Event {
  static readonly eventName = 'playing-album';
  constructor(
    readonly album: Album,
    /** It played already when the page opened. */
    readonly opening: boolean,
  ) {
    super(PlayingAlbumEvent.eventName);
  }
}

/** The library's album of an album playlist: the stored one is a copy. */
const albumOf = async (playlist: Playlist | null) => {
  if (playlist?.type !== 'album') return undefined;
  const id = playlist.tracks[0]?.id;
  const album = id ? (await musicdb).tracks[id]?.album : undefined;
  return album ?? undefined;
};

/**
 * The current playlist, below the column browser. It follows the player, not
 * the browser's selection: choosing another artist or album leaves it alone,
 * and it only changes when something new starts playing.
 */
@customElement('browse-playlist')
export class BrowsePlaylist extends LitElement {
  @state()
  playlist: Playlist | null = null;
  /** The library's album, when the playlist is an album. */
  @state()
  album: Album | undefined;
  /** Whether ReplayGain is on, to show the album gain. */
  @state()
  private replayGain = false;
  private shown = '';
  private currentId: string | undefined;
  /** Until the first playlist is shown, or there turned out to be none. */
  private opening = true;
  /** Counts refreshes: only the latest one is shown. */
  private refreshes = 0;
  private latestRefresh: Promise<void> = Promise.resolve();

  static styles = [
    smallMuted,
    trackList,
    css`
      /* A preferences-style page: it scrolls as a whole, with the
         playlist's title above its tracks in a boxed list. */
      :host {
        display: block;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
        /* following the playing track scrolls smoothly */
        --follow-scroll: smooth;
        @media (prefers-reduced-motion: reduce) {
          --follow-scroll: auto;
        }
      }
      .page {
        display: grid;
        gap: 1.5rem;
        box-sizing: border-box;
        /* the floating player covers the end of the pane: room to scroll
           the last track clear of it */
        padding: 1.5rem 1.5rem calc(3rem + var(--player-height, 0px));
      }
      header {
        display: flex;
        align-items: center;
        gap: 1.5rem;
        min-width: 0;
        h2 {
          margin: 0;
          font-size: 1.5rem;
          font-weight: var(--title-weight);
        }
        p {
          margin: 0;
        }
        h2,
        p {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        app-link {
          color: inherit;
        }
      }
      .details {
        display: grid;
        gap: 0.25rem;
        min-width: 0;
      }
      replaygain-action::part(button) {
        justify-self: start;
        margin-top: 0.5rem;
      }
      album-art {
        flex: none;
        width: 128px;
        height: 128px;
        border-radius: var(--radius-medium);
        overflow: hidden;
        box-shadow: var(--card-shadow);
        cursor: pointer;
        &:focus-visible {
          outline: 2px solid var(--focus-ring);
          outline-offset: 2px;
        }
        /* the large art in the overlay takes over its transition name */
        &:has(~ album-art-overlay[open]) {
          view-transition-name: none !important;
        }
      }
      .disc {
        display: grid;
        gap: 0.5rem;
      }
      .disc-title {
        margin: 0;
        padding-inline: 0.125rem;
        font-size: 1rem;
        font-weight: var(--strong-weight);
      }
      .empty {
        display: grid;
        place-items: center;
        min-height: 100%;
        margin: 0;
        padding: 1rem;
        box-sizing: border-box;
        text-align: center;
      }
    `,
  ];

  protected readonly settingsService = new ServiceConsumer(
    this,
    settingsContext,
    (settings, signal) => {
      settings.on('change', () => void this._readSettings(), { signal });
    },
  );

  connectedCallback() {
    super.connectedCallback();
    void this._readSettings();
  }

  private async _readSettings() {
    this.replayGain = !!(await getSettingByName('replaygain'));
  }

  private readonly playback = new ServiceConsumer(
    this,
    playerContext,
    (playback, signal) => {
      playback.on('track-change', update => void this._trackChanged(update), {
        signal,
      });
      playback.on('playlist-loaded', () => void this.refresh(), { signal });
      // starting or stopping playback shows or clears the playlist
      playback.on('active-change', () => void this.refresh(), { signal });
      void this.refresh();
    },
  );

  /** A reloaded collection has new albums: the header shows the new one. */
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this._reloadAlbum(), { signal });
    },
  );

  private async _reloadAlbum() {
    const album = await albumOf(this.playlist);
    if (album !== this.album) this.album = album;
  }

  /**
   * Reads the current playlist again, and shows it if it changed. With
   * nothing playing there is no playlist to show, even if one is saved.
   */
  refresh() {
    this.latestRefresh = this._refresh(++this.refreshes);
    return this.latestRefresh;
  }

  /** Waits until the refreshes asked for so far are done. */
  private async _refreshed() {
    let pending;
    do {
      pending = this.latestRefresh;
      await pending;
    } while (pending !== this.latestRefresh);
  }

  /*
   * Refreshes overlap: several events can ask for one at once, each reading
   * the stored playlist. Only the latest is shown, so an older one that
   * finishes last cannot put back a playlist that has gone, or none at all.
   * It counts as shown only once it is, so one that fails is tried again by
   * the next.
   */
  private async _refresh(run: number) {
    try {
      const playing = this.playback.value?.active ?? false;
      const playlist = playing ? ((await getCurrentPlaylist()) ?? null) : null;
      if (run !== this.refreshes) return;
      const next = signature(playlist);
      if (next === this.shown) {
        this.opening = false;
        return;
      }
      const album = await albumOf(playlist);
      if (run !== this.refreshes) return;
      const { opening } = this;
      this.opening = false;
      const changed = album !== this.album;
      this.shown = next;
      this.album = album;
      this.playlist = playlist;
      if (changed && album) {
        this.dispatchEvent(new PlayingAlbumEvent(album, opening));
      }
    } catch (error) {
      console.error('Unable to show the current playlist:', error);
    }
  }

  private async _trackChanged({ track }: PlayerTrackUpdate) {
    void this.refresh();
    await this._refreshed();
    if (!track?.id || track.id === this.currentId) return;
    // the first track it follows is where it opens; later ones animate
    const smooth = this.currentId !== undefined;
    this.currentId = track.id;
    // follow the playing track, unless you are looking around the list
    if (this.matches(':hover, :focus-within')) return;
    const index = this.playlist?.tracks.findIndex(({ id }) => id === track.id);
    if (index === undefined || index < 0) return;
    await this.updateComplete;
    // a playlist holds a few hundred tracks at most: its rows are all there
    const row = this.renderRoot.querySelectorAll('track-in-list')[index];
    // in the middle, so the tracks coming up show below it
    row?.scrollIntoView({
      block: 'center',
      behavior: smooth ? followScroll(this) : 'auto',
    });
  }

  private async _play(track: Track) {
    const playlist = this.playlist;
    if (!playlist) return;
    const index = playlist.tracks.findIndex(({ id }) => id === track.id);
    await setCurrentPlaylist({ ...playlist, index: Math.max(index, 0) });
    this.playback.value?.startCurrentPlaylist();
  }

  private _openOverlay() {
    this.renderRoot.querySelector<AlbumArtOverlay>('album-art-overlay')?.open();
  }

  private _overlayKey = onActivateKey(() => this._openOverlay());

  private _renderAlbum(album: Album) {
    const artist = albumArtistName(album);
    return html`<header>
      <album-art
        artist=${artist}
        album=${album.name}
        mbid=${album.mbid}
        album-key=${album.key}
        dimension="256"
        static
        part="album-art"
        role="button"
        tabindex="0"
        aria-label="Show the album art"
        @click=${this._openOverlay}
        @keydown=${this._overlayKey}
      ></album-art>
      <album-art-overlay
        exportparts="album-art"
        artist=${artist}
        album=${album.name}
        mbid=${album.mbid}
        album-key=${album.key}
      ></album-art-overlay>
      <div class="details">
        <h2>
          <app-link href=${album.url()} title="Open the album page"
            >${album.name}</app-link
          >
        </h2>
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
            this.replayGain && album.albumGain
              ? html` • Album gain: ${album.albumGain} dB`
              : nothing
          }
        </p>
        ${
          this.replayGain
            ? html`<replaygain-action
                .album=${album}
                @replaygain=${() => this.requestUpdate()}
              ></replaygain-action>`
            : nothing
        }
      </div>
    </header>`;
  }

  private _renderHeader(playlist: Playlist) {
    if (this.album) return this._renderAlbum(this.album);
    return html`<header>
      <div class="details">
        <h2>${playlist.name}</h2>
        <p class="small muted">${countOf(playlist.tracks.length, 'track')}</p>
      </div>
    </header>`;
  }

  /** An album's tracks, per disc when it has more than one. */
  private _renderDiscs(playlist: Playlist) {
    const discs = Map.groupBy(playlist.tracks, ({ disc }) => disc || 1);
    // the disc headings say which disc: the rows only number the track
    const row = (track: Track) =>
      renderTrackInList(
        track,
        playlist.type,
        t => void this._play(t),
        undefined,
        false,
      );
    if (discs.size < 2) {
      return html`<div class="track-list">${playlist.tracks.map(row)}</div>`;
    }
    return [...discs].map(
      ([disc, tracks]) =>
        html`<section class="disc">
          <h3 class="disc-title">Disc ${disc}</h3>
          <div class="track-list">${tracks.map(row)}</div>
        </section>`,
    );
  }

  render() {
    const { playlist } = this;
    if (!playlist?.tracks.length) {
      return html`<p class="empty small muted">
        Choose a track above to start playing.
      </p>`;
    }
    if (playlist.type === 'album') {
      return html`<div class="page">
        ${this._renderHeader(playlist)} ${this._renderDiscs(playlist)}
      </div>`;
    }
    return html`<div class="page">
      ${this._renderHeader(playlist)}
      <div class="track-list">
        ${playlist.tracks.map(track =>
          renderTrackInList(
            track,
            playlist.type,
            t => void this._play(t),
            undefined,
            true,
            numbersTracks(playlist),
          ),
        )}
      </div>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'browse-playlist': BrowsePlaylist;
  }
  interface HTMLElementEventMap {
    [PlayingAlbumEvent.eventName]: PlayingAlbumEvent;
  }
}
