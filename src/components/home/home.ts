import { LitElement, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import container from '../../styles/container';
import headerLink from '../../styles/header-link';
import headers from '../../styles/headers';
import home from '../../styles/home';
import panel from '../../styles/panel';
import smallMuted from '../../styles/small-muted';
import {
  libraryContext,
  playerContext,
  sessionContext,
  settingsContext,
} from '../../services/contexts';
import type { PlayerTrackUpdate } from '../../services/player-service';
import { ServiceConsumer } from '../../services/service-consumer';
import type { SettingChange } from '../../services/settings-service';
import type { RecentTrack } from '../../utils/recently-played';
import { getJwt, getRSSFeed, getServer } from '../../utils/node-mp3stream';
import { parseReleaseFeed, type Release } from '../../utils/release-feed';
import { HISTORY_ROUTE } from '../../utils/history/model';
import { getSettingByName } from '../../utils/settings';
import { albumPlaceholder } from '../album-art/defaultart';
import { lovedHeartIcon } from '../icons/heart';
import { hqIcon } from '../icons/hq';
import musicdb from '../musicdb';

import '../album/album-in-grid';
import '../plugins/plugin-home-panels';
import '../album-art/album-art';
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
  recentAdded: Array<any> = [];
  @state()
  newReleases: Release[] = [];
  private feedRequest = 0;
  @state()
  currentTrack: any = null;
  private readonly recent = new RecentlyPlayedController(this);

  private readonly LATEST_ADDITIONS = 12;

  static styles = [container, headers, headerLink, smallMuted, panel, home];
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
  protected readonly settingsService = new ServiceConsumer(
    this,
    settingsContext,
    (settings, signal) => {
      settings.on(
        'change',
        change => {
          if (change.setting === 'historyHomePanel') {
            void this._showHistoryPanel(change.value);
          }
          if (change.setting === 'recentlyListenedLimit') {
            this.recent.setLimit(Number(change.value));
          }
          void this._updateFeed(change);
        },
        { signal },
      );
    },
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
            artist: track.trackArtist,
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

    this.historyPanelRead = this._readHistoryPanel();
    void this._init();
  }
  /** This week's listening, a setting: its code loads only when it is on. */
  @state()
  historyPanel = false;
  /** Resolves once it is known whether the panel shows. */
  private historyPanelRead?: Promise<void>;
  private async _readHistoryPanel() {
    try {
      void this._showHistoryPanel(await getSettingByName('historyHomePanel'));
    } catch (error) {
      console.error('Unable to read the home page settings:', error);
    }
  }
  private async _showHistoryPanel(on: boolean) {
    // shown before its code is there: the styles keep its place until then
    this.historyPanel = on;
    if (!on) return;
    try {
      await import('../history/history-panel');
    } catch (error) {
      console.error('Unable to load this week:', error);
      this.historyPanel = false;
    }
  }
  async _init() {
    // the panel's place comes first, so the albums do not move down for it
    const [mdb] = await Promise.all([musicdb, this.historyPanelRead]);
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
      getRSSFeed(server, jwt, feedURL),
      musicdb,
    ]);
    return parseReleaseFeed(feed, mdb);
  }
  _formatDate(dateString: string, track: any = null) {
    const date = new Date(Number(dateString) * 1000);
    if (dateString === '0') {
      const state = !track || track.isPlaying ? 'Playing' : 'Paused';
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

  private _renderCurrentTrack() {
    return html`<li>
      <div>
        <album-art
          artist="${artistName(this.currentTrack?.artist)}"
          album="${this.currentTrack?.album?.name}"
          mbid="${this.currentTrack?.album?.mbid}"
          dimension="70"
          static
        ></album-art>
      </div>
      <span class="details">
        <span class="title"
          ><span class="name"
            >${this.currentTrack?.trackArtist} •
            ${this.currentTrack?.title}</span
          ></span
        >
        <span class="small muted">${this.currentTrack?.album?.name}</span>
      </span>
      <span class="time">${this._formatDate('0', this.currentTrack)}</span>
    </li>`;
  }
  private _renderRecentTrack(track: RecentTrack) {
    const label = `${track.artist} • ${track.title}`;
    return html`<li class="${track.dummy ? 'dummy' : ''}">
      <div>
        ${
          track.dummy
            ? html`<svg
                class="album-art placeholder"
                viewBox="0 0 128 128"
                aria-hidden="true"
              >
                ${albumPlaceholder}
              </svg>`
            : html`<album-art
                artist=${track.artist}
                album=${track.album}
                mbid=${track.mbid ?? ''}
                dimension="70"
                static
              ></album-art>`
        }
      </div>
      <span class="details">
        <span class="title"
          ><span class="name">${label}</span>${
            track.loved
              ? html`<span class="heart" title="Loved">${lovedHeartIcon}</span>`
              : nothing
          }</span
        >
        <span class="small muted">${track.album}</span>
      </span>
      <span class="time">
        ${this._formatDate(String(track.listenedAt || 0), track)}
      </span>
    </li>`;
  }
  /**
   * The track that is playing has its own row at the top; once it has been
   * scrobbled it also shows up as a listen, so that copy is left out.
   */
  /**
   * The track that is playing or paused right now. A stopped player has
   * none: its last track is neither, and shows only as a listen.
   */
  private get _nowPlaying() {
    const track = this.currentTrack;
    return track?.isPlaying || track?.isPaused ? track : null;
  }
  private _isCurrentListen(track: RecentTrack) {
    const current = this._nowPlaying;
    if (!current || track.dummy) return false;
    const same = (a?: string, b?: string) =>
      a?.trim().toLowerCase() === b?.trim().toLowerCase();
    const window = (Number(current.duration) || 600_000) / 1000 + 60;
    return (
      same(current.trackArtist, track.artist) &&
      same(current.title, track.title) &&
      Date.now() / 1000 - track.listenedAt < window
    );
  }
  private _renderRecentTracks() {
    const tracks = this.recent.tracks
      .filter(track => !this._isCurrentListen(track))
      .slice(0, this.recent.limit);
    if (!tracks.length && !this._nowPlaying) return nothing;

    return html`<div class="container">
      <h2 class="header with-link">
        Recently listened
        <a class="header-link" href=${HISTORY_ROUTE}>Listening history</a>
      </h2>
      <ol class="recent">
        ${this._nowPlaying ? this._renderCurrentTrack() : nothing}
        ${tracks.map(track => this._renderRecentTrack(track))}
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
                  (album: any) => html`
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
    // live listening first, then this week's summary of it, then what
    // plugins add
    return html`
      ${this._renderRecentTracks()}
      ${
        this.historyPanel
          ? html`<div class="container">
              <history-panel></history-panel>
            </div>`
          : nothing
      }
      <plugin-home-panels></plugin-home-panels>
      ${this._renderRecentlyAdded()} ${this._renderNewReleases()}
    `;
  }
}
