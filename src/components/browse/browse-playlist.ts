import { LitElement, css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import albumPlaylist from '../../styles/album-playlist';
import smallMuted from '../../styles/small-muted';
import trackList from '../../styles/track-list';
import { countOf } from '../../utils/album-info';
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
import {
  albumOf,
  renderAlbumHeader,
  renderAlbumTracks,
} from '../playlists/album-playlist';
import '../track/track';
import { numbersTracks, renderTrackInList } from '../track/track-in-list-view';
import { followScroll } from '../../utils/follow-scroll';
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
    albumPlaylist,
    css`
      /* A preferences-style page: it scrolls as a whole, with the
         playlist's title above its tracks in a boxed list. */
      :host {
        display: block;
        min-height: 0;
        overflow-y: auto;
        scrollbar-width: var(--scrollbar-width);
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
        padding: 1.5rem 1.5rem
          calc(3rem + var(--player-height, 0px) * var(--frosted-glass));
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
      playback.on('playlist-extended', () => void this.refresh(), { signal });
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
      if (changed && album && playlist?.type === 'album') {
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

  private _renderHeader(playlist: Playlist) {
    if (this.album) {
      return renderAlbumHeader(
        this.album,
        this.replayGain ? () => this.requestUpdate() : undefined,
      );
    }
    return html`<header class="playlist-header">
      <div class="details">
        <h2>${playlist.name}</h2>
        <p class="small muted">${countOf(playlist.tracks.length, 'track')}</p>
      </div>
    </header>`;
  }

  render() {
    const { playlist } = this;
    if (!playlist?.tracks.length) {
      return html`<p class="empty small muted">
        Choose a track above to start playing.
      </p>`;
    }
    if (this.album) {
      return html`<div class="page">
        ${this._renderHeader(playlist)}
        ${renderAlbumTracks(playlist, t => void this._play(t))}
      </div>`;
    }
    return html`<div class="page">
      ${this._renderHeader(playlist)}
      <div class="track-list">
        ${playlist.tracks.map((track, index) =>
          renderTrackInList(
            track,
            playlist.type,
            t => void this._play(t),
            undefined,
            true,
            numbersTracks(playlist),
            index,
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
