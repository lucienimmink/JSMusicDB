import { LitElement, html, nothing } from 'lit';
import { SettingWatch } from '../../services/setting-watch';
import { customElement, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { repeat } from 'lit/directives/repeat.js';
import container from '../../styles/container';
import headers from '../../styles/headers';
import home from '../../styles/home';
import panel from '../../styles/panel';
import smallMuted from '../../styles/small-muted';
import {
  libraryContext,
  playerContext,
  sessionContext,
} from '../../services/contexts';
import type { PlayerTrackUpdate } from '../../services/player-service';
import { ServiceConsumer } from '../../services/service-consumer';
import type { SettingChange } from '../../services/settings-service';
import type { RecentTrack } from '../../utils/recently-played';
import { getJwt, getServer } from '../../utils/node-mp3stream';
import {
  parseReleaseFeed,
  readReleaseFeed,
  type Release,
} from '../../utils/release-feed';
import { getSettingByName } from '../../utils/settings';
import { albumPlaceholder } from '../album-art/defaultart';
import { lovedHeartIcon } from '../icons/heart';
import { hqIcon } from '../icons/hq';
import musicdb, { type Album, type Track } from '../musicdb';

import '../album/album-in-grid';
import '../plugins/plugin-home-panels';
import '../album-art/album-art';
import { RecentRows, type RecentRow } from './recent-rows';
import { RecentlyPlayedController } from './recently-played-controller';
import { LOCALE, getRelativeTime } from '../../utils/date';
import { artistName } from '../../utils/album-info';

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat(LOCALE, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

@customElement('home-nav')
export class HomeNav extends LitElement {
  @state()
  recentAdded: Album[] = [];
  @state()
  newReleases: Release[] = [];
  private feedRequest = 0;
  @state()
  currentTrack: Track | null = null;
  private readonly recent = new RecentlyPlayedController(this);
  private readonly rows = new RecentRows<Track>();
  /** Whether the last render had listens. */
  private listed = false;

  private readonly LATEST_ADDITIONS = 12;

  static styles = [container, headers, smallMuted, panel, home];
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this._init(), { signal });
    },
  );
  protected readonly session = new ServiceConsumer(
    this,
    sessionContext,
    (session, signal) => {
      // recently played comes from Last.fm or ListenBrainz
      session.on('account-change', () => this.recent.restart(), { signal });
    },
  );
  protected readonly limitSetting = new SettingWatch(
    this,
    'recentlyListenedLimit',
    limit => this.recent.setLimit(Number(limit)),
    { read: false },
  );
  protected readonly feedSetting = new SettingWatch(
    this,
    'feed',
    () => void this._updateFeed(),
    { read: false },
  );
  protected readonly playback = new ServiceConsumer(
    this,
    playerContext,
    (playback, signal) => {
      this.currentTrack = playback.currentTrack ?? null;
      playback.on('track-change', update => this._updatePlayer(update), {
        signal,
      });
      playback.on(
        'scrobble',
        ({ track, loved, listenedAt }) =>
          this.recent.addListen({
            artist: track.credit,
            title: track.title,
            album: track.album?.name ?? '',
            loved,
            listenedAt,
          }),
        { signal },
      );
    },
  );
  connectedCallback() {
    super.connectedCallback();

    void this._init();
  }
  async _init() {
    const mdb = await musicdb;
    if (!this.isConnected) return;
    this.recentAdded = mdb.getLatestAdditions(this.LATEST_ADDITIONS);
    await this._updateFeed();
  }
  _updatePlayer({ track }: PlayerTrackUpdate) {
    this.currentTrack = track;
    this.requestUpdate();
  }
  async _updateFeed(setting?: SettingChange) {
    if (setting?.setting && setting.setting !== 'feed') return;
    // Only the latest request may set the list, so a slow, older response
    // cannot overwrite a newer one (or a feed that was cleared meanwhile).
    const request = ++this.feedRequest;
    let releases: Release[] = [];
    try {
      releases = await this._loadReleases();
    } catch (error) {
      console.error('Unable to load the release feed:', error);
    }
    if (request === this.feedRequest) this.newReleases = releases;
  }
  private async _loadReleases(): Promise<Release[]> {
    const feedURL = await getSettingByName('feed');
    if (!feedURL) return [];
    const [jwt, server] = await Promise.all([getJwt(), getServer()]);
    if (!jwt || !server) return [];
    const [feed, mdb] = await Promise.all([
      readReleaseFeed(server, jwt, feedURL),
      musicdb,
    ]);
    return parseReleaseFeed(feed, mdb);
  }
  /** When a track played; '0' is now, playing or paused. */
  _formatDate(dateString: string, playing = true) {
    const date = new Date(Number(dateString) * 1000);
    if (dateString === '0') {
      const state = playing ? 'Playing' : 'Paused';
      return html`<span class="playing">${state}</span>
        <span class="small muted">right now</span>`;
    }

    const dateTime = DATE_TIME_FORMATTER.format(date).split(', ');
    return html`
      <span>${dateTime[1]}</span>
      <span class="small muted"
        >${getRelativeTime(date.getTime(), { skipToday: true })}</span
      >
    `;
  }

  private _renderRow({ id, now, listen, leaving }: RecentRow<Track>) {
    const artist = now ? artistName(now.artist) : listen?.artist;
    const album = now ? now.album?.name : listen?.album;
    const label = `${now ? now.credit : artist} • ${now?.title ?? listen?.title}`;
    return html`<li
      class=${listen?.dummy ? 'dummy' : ''}
      data-row=${id}
      ?hidden=${leaving}
    >
      <div>
        ${
          listen?.dummy
            ? html`<svg
                class="album-art placeholder"
                viewBox="0 0 128 128"
                aria-hidden="true"
              >
                ${albumPlaceholder}
              </svg>`
            : html`<album-art
                artist=${ifDefined(artist)}
                album=${ifDefined(album)}
                mbid=${(now ? now.album?.mbid : listen?.mbid) ?? ''}
                album-key=${now?.album?.key ?? ''}
                dimension="48"
                static
              ></album-art>`
        }
      </div>
      <span class="details">
        <span class="title"
          ><span class="name">${label}</span>${
            listen?.loved
              ? html`<span class="heart" title="Loved">${lovedHeartIcon}</span>`
              : nothing
          }</span
        >
        <span class="small muted">${album}</span>
      </span>
      <span class="time"
        >${this._formatDate(String(listen?.listenedAt || 0), now?.isPlaying || leaving)}</span
      >
    </li>`;
  }
  /**
   * The track that is playing or paused right now. A stopped player has
   * none: its last track is neither, and shows only as a listen.
   */
  private get _nowPlaying() {
    const track = this.currentTrack;
    return track?.isPlaying || track?.isPaused ? track : null;
  }
  /**
   * The track that is playing has its own row at the top; once it has been
   * scrobbled it also shows up as a listen, so that copy is left out.
   */
  private _isListenOf(current: Track | null, track: RecentTrack) {
    if (!current || track.dummy) return false;
    const same = (a?: string, b?: string) =>
      a?.trim().toLowerCase() === b?.trim().toLowerCase();
    const window = (Number(current.duration) || 600_000) / 1000 + 60;
    return (
      same(current.credit, track.artist) &&
      same(current.title, track.title) &&
      Date.now() / 1000 - track.listenedAt < window
    );
  }
  private _renderRecentTracks() {
    const now = this._nowPlaying;
    const tracks = this.recent.tracks
      .filter(track => !this._isListenOf(now, track))
      .slice(0, this.recent.limit);
    const rows = this.rows.update(
      now
        ? { track: now, isListen: listen => this._isListenOf(now, listen) }
        : undefined,
      tracks,
    );
    // the list as it is found shows at once, and only what changes in it moves
    const live = this.listed;
    this.listed = tracks.some(track => !track.dummy);
    if (!tracks.length && !now) return nothing;

    return html`<div class="container">
      <h2 class="header">Recently listened</h2>
      <ol class="recent ${live ? 'live' : ''}">
        ${repeat(
          rows,
          ({ id }) => id,
          row => this._renderRow(row),
        )}
      </ol>
    </div>`;
  }
  private _renderRecentlyAdded() {
    return html`${
      this.recentAdded.length > 0
        ? html`
            <div class="container">
              <h2 class="header">Recently added</h2>
              <div class="grid">
                ${this.recentAdded?.map(
                  album => html`
                    <album-in-grid
                      .album=${album}
                      home
                      exportparts="album-art"
                    ></album-in-grid>
                  `,
                )}
              </div>
            </div>
          `
        : nothing
    }`;
  }
  private _renderNewReleases() {
    return html`${
      this.newReleases.length > 0
        ? html` <div class="container">
            <h2 class="header">
              New releases
              <span class="small muted">(${this.newReleases.length})</span>
            </h2>
            <ol>
              ${this.newReleases.map(
                release =>
                  html` <a
                    href=${ifDefined(release.link)}
                    target="_blank"
                    rel="noopener"
                  >
                    <div>
                      <album-art
                        artist="${release.artist}"
                        album="${release.album}"
                        dimension="70"
                        static
                      ></album-art>
                    </div>
                    <span class="details"
                      ><span>
                        ${release.artist} &bull; ${release.album}
                        ${
                          release.isHires
                            ? html`<span class="small muted hq-icon"
                                >${hqIcon}</span
                              >`
                            : nothing
                        }
                      </span>
                    </span>
                  </a>`,
              )}
            </ol>
          </div>`
        : nothing
    }`;
  }

  render() {
    // live listening first, and what plugins add last
    return html`
      ${this._renderRecentTracks()} ${this._renderRecentlyAdded()}
      ${this._renderNewReleases()}
      <plugin-home-panels></plugin-home-panels>
    `;
  }
}
