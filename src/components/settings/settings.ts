import { clear, createStore } from 'idb-keyval';
import { LitElement, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import buttons from '../../styles/buttons';
import container from '../../styles/container';
import headers from '../../styles/headers';
import responsive from '../../styles/responsive';
import settings from '../../styles/settings';
import smallMuted from '../../styles/small-muted';
import {
  libraryContext,
  sessionContext,
  settingsContext,
} from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import { getLastFMUserName, removeLastFMLink } from '../../utils/lastfm';
import {
  getJwt,
  getRescan,
  getServer,
  getVersion,
  resetServer,
} from '../../utils/node-mp3stream';
import {
  DEFAULT_SETTINGS,
  getLastParsed,
  getSettings,
  PLAYLIST_SIZE,
  type SettingName,
  type Settings,
} from '../../utils/settings';
import { cloudDownloadIcon } from '../icons/cloudDownload';
import { disconnectIcon } from '../icons/disconnect';
import { syncIcon } from '../icons/sync';
import { trashIcon } from '../icons/trash';
import { unlinkIcon } from '../icons/unlink';
import musicdb, { type MusicDB, updateAndRefresh } from '../musicdb';
import { LOCALE } from '../../utils/date';
import forms from '../../styles/forms';
import { formatDuration } from '../../utils/time';

const PARSED_DATE_FORMATTER = new Intl.DateTimeFormat(LOCALE, {
  dateStyle: 'full',
  timeStyle: 'medium',
});

@customElement('settings-nav')
export class SettingsNav extends LitElement {
  @state()
  settings: Settings;
  stats: any;
  @state()
  lastFMUsername: any;
  @state()
  mp3stream: any;
  mdb: MusicDB | null;
  @state()
  isReloading: boolean;
  showVersion: boolean;

  static get styles() {
    return [
      buttons,
      container,
      headers,
      smallMuted,
      responsive,
      forms,
      settings,
    ];
  }
  private readonly settingsService = new ServiceConsumer(this, settingsContext);
  private readonly session = new ServiceConsumer(this, sessionContext);
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this._init(), { signal });
      library.on('scan-progress', () => this._setIsReloadingTrue(), {
        signal,
      });
      library.on('scan-finished', () => void this._setIsReloadingFalse(), {
        signal,
      });
      library.on('sse-change', ({ connected }) => this._updateSEE(connected), {
        signal,
      });
    },
  );
  constructor() {
    super();
    this.settings = { ...DEFAULT_SETTINGS };
    this.stats = {};
    this.mdb = null;
    this.lastFMUsername = '';
    this.mp3stream = '';
    this.isReloading = false;
    this.showVersion = true;
    this._init();
    getSettings().then(async setting => {
      this.settings = setting;
      this.lastFMUsername = await getLastFMUserName();
      this.mp3stream = await getServer();
      if (this.mp3stream && this.stats) {
        this.stats.mp3stream = await getVersion(this.mp3stream);
        this.requestUpdate();
      }
    });
  }
  private async _init() {
    const mdb = await musicdb;
    this.mdb = mdb;
    this._populateStats();
  }
  private _setIsReloadingTrue() {
    this.isReloading = true;
  }
  private async _setIsReloadingFalse() {
    this.isReloading = false;
    await this._refreshCollection();
  }
  private _updateSEE(value: boolean) {
    this.stats.isUsingSSE = value;
  }
  private async _populateStats() {
    if (!this.mdb) return;
    const { totals } = this.mdb;
    this.stats.albums = totals.albums;
    this.stats.artists = totals.artists;
    this.stats.tracks = totals.tracks;
    this.stats.time = formatDuration(totals.playingTime);
    this.stats.parsingTime = totals.parsingTime;
    const date = await getLastParsed();
    this.stats.parsed = PARSED_DATE_FORMATTER.format(date);
    this.requestUpdate();
  }
  private async _toggle<K extends SettingName>(
    prop: K,
    _event: Event,
    value: Settings[K] | null = null,
  ) {
    const current = this.settings?.[prop];
    const next = (value ?? !current) as Settings[K];
    if (prop === 'visual' && next === false) {
      await this.settingsService.value?.set('smallArt', false, this);
    }
    await this.settingsService.value?.set(prop, next, this);
    this.settings = await getSettings();
  }
  private async _setFeed(e: Event) {
    const value = (e.target as HTMLInputElement).value;
    await this.settingsService.value?.set('feed', value, this);
    this.settings = await getSettings();
  }
  private async _reloadCollection() {
    const jwt = await getJwt();
    const server = await getServer();
    if (jwt && server) {
      try {
        await getRescan(server, jwt);
        this.isReloading = true;
      } catch (error) {
        console.error('Unable to reload collection:', error);
      }
    }
  }
  private async _refreshCollection() {
    this.stats.parsingTime = 0;
    this.requestUpdate();
    await updateAndRefresh();
    this._populateStats();
  }
  private async _resetmp3Stream() {
    await resetServer();
    this.mp3stream = null;
    this.session.value?.serverReset();
  }
  private async _resetLastfM() {
    await removeLastFMLink();
    this.lastFMUsername = null;
    this.session.value?.lastFmReset();
  }
  private _clearImageCache() {
    clear(createStore('album-art-db', 'album-art-store'));
  }
  private _showRecentlyListenedLimit(e: Event) {
    const value = (e.target as HTMLInputElement).value;
    this.settings = { ...this.settings, recentlyListenedLimit: value };
  }
  private async _setRecentlyListenedLimit(e: Event) {
    const value = (e.target as HTMLInputElement).value;
    this.settings.recentlyListenedLimit = value;
    await this.settingsService.value?.set('recentlyListenedLimit', value, this);
    this.settings = await getSettings();
  }
  private async _setPlaylistSize(e: Event) {
    const input = e.target as HTMLInputElement;
    if (!input.checkValidity() || input.value === '') return;
    await this.settingsService.value?.set(
      'playlistSize',
      input.valueAsNumber,
      this,
    );
    this.settings = await getSettings();
  }
  private _renderPlaylistSettings() {
    return html`<div class="container container-block">
      <h2 class="header">Playlist settings</h2>
      <p>
        <label>
          Number of tracks in a generated playlist
          <input
            name="playlistSize"
            type="number"
            inputmode="numeric"
            min=${PLAYLIST_SIZE.min}
            max=${PLAYLIST_SIZE.max}
            step="1"
            required
            placeholder="A whole number from ${PLAYLIST_SIZE.min} to ${PLAYLIST_SIZE.max}"
            .value=${String(this.settings.playlistSize)}
            @change=${(e: Event) => this._setPlaylistSize(e)}
          />
        </label>
      </p>
    </div>`;
  }
  private _renderUserInfo() {
    return html`<div class="container container-block">
      <h2 class="header">User settings</h2>
      <p>
        Linked to node-mp3stream server:
        ${this.mp3stream ? this.mp3stream : 'false'}
        ${
          this.mp3stream
            ? html`<button
                class="btn btn-secondary btn-small"
                @click=${this._resetmp3Stream}
              >
                <span class="icon">${disconnectIcon}</span> Disconnect
              </button>`
            : nothing
        }
      </p>
      <p>
        Linked to last.fm account:
        ${this?.lastFMUsername !== 'mdb-skipped' ? this.lastFMUsername : 'none'}
        ${
          this?.lastFMUsername
            ? html`<button
                class="btn btn-secondary btn-small"
                @click=${this._resetLastfM}
              >
                <span class="icon">${unlinkIcon}</span> ${
                  this?.lastFMUsername !== 'mdb-skipped'
                    ? html`Unlink`
                    : html`Link`
                }
              </button>`
            : nothing
        }
      </p>
      <p>
        ListenBrainz token:
        <input
          name="listenbrainzToken"
          type="password"
          aria-label="ListenBrainz token"
          placeholder="ListenBrainz token for scrobbling. Leave empty to disable."
          .value=${this.settings?.listenbrainzToken || ''}
          @change="${(e: Event) => this._toggle('listenbrainzToken', e, (e?.target as HTMLInputElement)?.value)}"
        />
      </p>
    </div>`;
  }
  private _renderCollectionSettings() {
    return html`<div class="container container-block">
      <h2 class="header">Collection settings</h2>
      <p>
        Collection:
        <button
          class="btn btn-secondary btn-small"
          ?disabled="${!this.stats?.parsingTime}"
          @click=${() => {
            this._refreshCollection();
          }}
        >
          <span class="icon">${syncIcon}</span> Refresh
        </button>
        <button
          class="btn btn-primary btn-small"
          ?disabled="${this.isReloading}"
          @click=${() => {
            this._reloadCollection();
          }}
        >
          <span class="icon">${cloudDownloadIcon}</span> Reload
        </button>
      </p>
      <p>
        Purge image cache:
        <button
          class="btn btn-secondary btn-small"
          @click=${this._clearImageCache}
        >
          <span class="icon">${trashIcon}</span> Clear
        </button>
      </p>
    </div>`;
  }
  private _renderPlayerSetting(setting: SettingName, label: string) {
    return html`<p>
      <label>
        <input
          name=${setting}
          type="checkbox"
          ?checked=${this.settings?.[setting]}
          @click="${(e: Event) => this._toggle(setting, e)}"
        />
        ${label}
      </label>
    </p>`;
  }
  private _renderPlayerSettings() {
    const toggles: [SettingName, string][] = [
      ['playliststate', 'Save playlist state'],
      ['manualScrobble', 'Manual scrobbling'],
      ['continues', 'Continues play mode'],
      ['replaygain', 'Apply replaygain'],
      ['followTrack', 'View follows track change'],
      [
        'showNowPlayingInAlbumOverlay',
        'Show now playing in album modal overlay',
      ],
    ];

    return html`<div class="container container-block">
      <h2 class="header">Player settings</h2>
      ${toggles.map(([setting, label]) =>
        this._renderPlayerSetting(setting, label),
      )}
    </div>`;
  }
  private _renderThemeSettings() {
    return html`
      <div class="container container-block">
        <h2 class="header">Theme settings</h2>
        <p>
          <label>
            <input
              name="dynamicTheme"
              type="checkbox"
              @click="${(e: Event) => this._toggle('dynamicTheme', e)}"
              ?checked=${this.settings?.dynamicTheme}
            />
            Dynamic accent colour
          </label>
        </p>
        <p class="radio-group">
          <label>
            <input
              name="theme"
              value="light"
              type="radio"
              @click="${(e: Event) => this._toggle('theme', e, 'light')}"
              .checked=${this.settings?.theme === 'light'}
            />
            Light theme
          </label>
          <label>
            <input
              name="theme"
              value="dark"
              type="radio"
              @click="${(e: Event) => this._toggle('theme', e, 'dark')}"
              .checked=${this.settings?.theme === 'dark'}
            />
            Dark theme
          </label>
          <label>
            <input
              name="theme"
              value="system"
              type="radio"
              @click="${(e: Event) => this._toggle('theme', e, 'system')}"
              .checked=${this.settings?.theme === 'system'}
            />
            System theme
          </label>
        </p>
        <p>
          <label>
            Recently listened limit
            <input
              name="recentlyListenedLimit"
              type="range"
              min="1"
              max="10"
              step="1"
              .value=${this.settings?.recentlyListenedLimit}
              @input="${(e: Event) => this._showRecentlyListenedLimit(e)}"
              @change="${(e: Event) => this._setRecentlyListenedLimit(e)}"
            />
            <output for="recentlyListenedLimit"
              >${this.settings?.recentlyListenedLimit}</output
            >
          </label>
        </p>
      </div>
    `;
  }
  private _renderNowPlayingSettings() {
    return html`
      <div class="container container-block md-up">
        <h2 class="header">Now playing screen settings</h2>
        <p>
          <label>
            <input
              name="visual"
              type="checkbox"
              @click="${(e: Event) => this._toggle('visual', e)}"
              .checked=${this.settings?.visual}
            />
            Show visualisation during playback
          </label>
        </p>
        ${
          this.settings?.visual
            ? html`
                <p>
                  <label>
                    <input
                      name="classicVis"
                      type="checkbox"
                      @click="${(e: Event) => this._toggle('classicVis', e)}"
                      .checked=${this.settings?.classicVis}
                    />
                    Show classic LED visualisation
                  </label>
                </p>
                <p>
                  <label>
                    <input
                      name="smallArt"
                      type="checkbox"
                      @click="${(e: Event) => this._toggle('smallArt', e)}"
                      .checked=${this.settings?.smallArt}
                    />
                    Show smaller album art
                  </label>
                </p>
              `
            : nothing
        }
      </div>
    `;
  }
  private _renderRSSFeedSettings() {
    return html`
      <div class="container container-block">
        <h2 class="header">RSS Feed for showing upcoming releases</h2>
        <p>
          <input
            name="feed"
            type="url"
            placeholder="RSS feed URL for upcoming releases. Leave empty to disable."
            .value=${this.settings?.feed || ''}
            @change="${(e: Event) => this._setFeed(e)}"
          />
        </p>
      </div>
    `;
  }
  private _renderInformation() {
    return html`<div class="container container-block">
      <h2 class="header">Statistics</h2>
      <table>
        <tr>
          <td class="small muted">Artists</td>
          <td class="small muted">Time needed to parse</td>
        </tr>
        <tr>
          <td>${this.stats?.artists}</td>
          <td>${this.stats?.parsingTime}ms</td>
        </tr>
        <tr>
          <td class="small muted">Albums</td>
          <td class="small muted">Last updated</td>
        </tr>
        <tr>
          <td>${this.stats?.albums}</td>
          <td>${this.stats?.parsed}</td>
        </tr>
        <tr>
          <td class="small muted">Tracks</td>
          <td class="small muted">Version</td>
        </tr>
        <tr>
          <td>${this.stats?.tracks}</td>
          <td>${import.meta.env.PACKAGE_VERSION}</td>
        </tr>
        <tr>
          <td class="small muted">Total playing time</td>
          <td class="small muted">Node-mp3stream version</td>
        </tr>
        <tr>
          <td>${this.stats?.time}</td>
          <td>${this.stats?.mp3stream}</td>
        </tr>
      </table>
    </div>`;
  }
  render() {
    return html`
      ${this._renderUserInfo()} ${this._renderCollectionSettings()}
      ${this._renderPlayerSettings()} ${this._renderPlaylistSettings()}
      ${this._renderThemeSettings()} ${this._renderNowPlayingSettings()}
      ${this._renderRSSFeedSettings()} ${this._renderInformation()}
    `;
  }
}
