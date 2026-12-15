import { clear } from 'idb-keyval';
import { artStore } from '../album-art/art-store';
import { html, nothing } from 'lit';
import { customElement, query, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import boxedList from '../../styles/boxed-list';
import buttons from '../../styles/buttons';
import forms from '../../styles/forms';
import dialog from '../../styles/dialog';
import settings from '../../styles/settings';
import {
  libraryContext,
  pluginContext,
  sessionContext,
  settingsContext,
} from '../../services/contexts';
import './plugins-preferences';
import './naming-scheme-preferences';
import { ServiceConsumer } from '../../services/service-consumer';
import { getLastFMUserName, removeLastFMLink } from '../../utils/lastfm';
import { getListenBrainzUserName } from '../../utils/listenbrainz';
import {
  getLinkedListenBrainzUser,
  isListenBrainzSkipped,
  resetListenBrainzSetUp,
  setLinkedListenBrainzUser,
} from '../../utils/listenbrainz-session';
import {
  getJwt,
  getRescan,
  getServer,
  resetServer,
} from '../../utils/node-mp3stream';
import {
  DEFAULT_SETTINGS,
  getLastParsed,
  getSettings,
  PLAYLIST_SIZE,
  type SettingName,
  type Settings,
  type Theme,
} from '../../utils/settings';
import { albumsIcon } from '../icons/albums';
import { appearanceIcon } from '../icons/appearance';
import { peopleIcon } from '../icons/people';
import { playIcon } from '../icons/play';
import { pluginIcon } from '../icons/plugin';
import { AppDialog, DIALOG_ID, dialogHeader } from '../dialog/app-dialog';
import '../alerts/update-alert';
import musicdb, { type MusicDB, updateAndRefresh } from '../musicdb';
import { LOCALE } from '../../utils/date';
import { formatDuration } from '../../utils/time';
import {
  isPeriod,
  isSourceKind,
  PERIODS,
  SOURCE_NAME,
} from '../../utils/history/model';

type SwitchSetting = {
  [K in SettingName]: Settings[K] extends boolean ? K : never;
}[SettingName];

const RECENTLY_LISTENED_LIMIT = { min: 1, max: 10 } as const;

const PAGES = [
  { id: 'accounts', title: 'Accounts', icon: peopleIcon },
  { id: 'playback', title: 'Playback', icon: playIcon },
  { id: 'appearance', title: 'Appearance', icon: appearanceIcon },
  { id: 'library', title: 'Library', icon: albumsIcon },
  // only when the server has plugin support (see pages)
  { id: 'plugins', title: 'Plugins', icon: pluginIcon },
] as const;
type Page = (typeof PAGES)[number];
type PageId = Page['id'];
const isPageId = (id: unknown): id is PageId =>
  PAGES.some(page => page.id === id);

const PARSED_DATE_FORMATTER = new Intl.DateTimeFormat(LOCALE, {
  dateStyle: 'full',
  timeStyle: 'medium',
});

/**
 * AdwPreferencesDialog: the preferences as a dialog over the current view,
 * with a view switcher for its pages. show() opens it, at a page if given.
 */
@customElement('preferences-dialog')
export class PreferencesDialog extends AppDialog {
  @state()
  page: PageId = PAGES[0].id;
  @state()
  private open = false;
  @query('.dialog-content')
  private content?: HTMLElement;
  @state()
  settings: Settings = { ...DEFAULT_SETTINGS };
  stats: any = {};
  @state()
  lastFMUsername: any = '';
  /** The linked user, 'skipped', or null while not set up. */
  @state()
  listenBrainz: string | null = null;
  @state()
  mp3stream: any = '';
  mdb: MusicDB | null = null;
  @state()
  isReloading = false;
  showVersion = true;

  static styles = [buttons, forms, boxedList, dialog, settings];
  private readonly settingsService = new ServiceConsumer(this, settingsContext);
  /** The Plugins page shows once the server says it has plugin support. */
  private readonly plugins = new ServiceConsumer(
    this,
    pluginContext,
    (plugins, signal) => {
      plugins.on('change', () => this.requestUpdate(), { signal });
    },
  );
  /** The pages to show, in order. */
  private get pages(): readonly Page[] {
    const plugins = this.plugins.value;
    const hasPlugins = !!plugins?.supported || !!plugins?.list().length;
    return PAGES.filter(page => page.id !== 'plugins' || hasPlugins);
  }
  private readonly session = new ServiceConsumer(
    this,
    sessionContext,
    (session, signal) => {
      session.on('account-change', () => void this._loadAccounts(), {
        signal,
      });
    },
  );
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
    this._init();
    void this._loadAccounts();
  }
  private async _loadAccounts() {
    this.settings = await getSettings();
    this.lastFMUsername = await getLastFMUserName();
    void this._loadListenBrainz(this.settings.listenbrainzToken);
    this.mp3stream = await getServer();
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
  private async _save<K extends SettingName>(prop: K, value: Settings[K]) {
    await this.settingsService.value?.set(prop, value, this);
    this.settings = await getSettings();
  }
  private async _setSwitch(prop: SwitchSetting, e: Event) {
    const { checked } = e.target as HTMLInputElement;
    if (prop === 'visual' && !checked) {
      await this.settingsService.value?.set('smallArt', false, this);
    }
    await this._save(prop, checked);
  }
  private _setTheme(e: Event) {
    return this._save('theme', (e.target as HTMLSelectElement).value as Theme);
  }
  private _setHistorySource(e: Event) {
    const { value } = e.target as HTMLSelectElement;
    if (isSourceKind(value)) return this._save('historySource', value);
  }
  private _setHistoryPeriod(e: Event) {
    const { value } = e.target as HTMLSelectElement;
    if (isPeriod(value)) return this._save('historyPeriod', value);
  }
  private _setText(prop: 'feed', e: Event) {
    const input = e.target as HTMLInputElement;
    if (!input.checkValidity()) return;
    return this._save(prop, input.value.trim());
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
    this.session.value?.changed('mp3stream');
  }
  private async _resetLastfM() {
    await removeLastFMLink();
    this.lastFMUsername = null;
    this.session.value?.changed('lastfm');
  }
  private async _loadListenBrainz(token: string) {
    if (!token) {
      this.listenBrainz = (await isListenBrainzSkipped()) ? 'skipped' : null;
      return;
    }
    const user = await getLinkedListenBrainzUser();
    if (user) {
      this.listenBrainz = user;
      return;
    }
    // linked before the user name was saved
    try {
      const userName = await getListenBrainzUserName(token);
      await setLinkedListenBrainzUser(userName);
      this.listenBrainz = userName;
    } catch {
      this.listenBrainz = 'Linked';
    }
  }
  private async _resetListenBrainz() {
    await this._save('listenbrainzToken', '');
    await resetListenBrainzSetUp();
    this.listenBrainz = null;
    this.session.value?.changed('listenbrainz');
  }
  private _clearImageCache() {
    void clear(artStore);
  }
  private _setNumber(prop: 'playlistSize' | 'recentlyListenedLimit', e: Event) {
    const input = e.target as HTMLInputElement;
    if (!input.checkValidity() || input.value === '') return;
    return prop === 'playlistSize'
      ? this._save(prop, input.valueAsNumber)
      : this._save(prop, input.value);
  }
  private _rowText(title: string, subtitle?: unknown) {
    return html`<span class="row-text">
      <span class="row-title">${title}</span>
      ${
        subtitle ? html`<span class="row-subtitle">${subtitle}</span>` : nothing
      }
    </span>`;
  }
  /* AdwActionRow */
  private _actionRow(title: string, subtitle: unknown, suffix: unknown) {
    return html`<div class="row">
      ${this._rowText(title, subtitle)}
      <span class="row-suffix">${suffix}</span>
    </div>`;
  }
  /* AdwSwitchRow */
  private _switchRow(
    setting: SwitchSetting,
    title: string,
    subtitle?: string,
    disabled = false,
    className = '',
  ) {
    return html`<label class="row ${className}">
      ${this._rowText(title, subtitle)}
      <input
        name=${setting}
        type="checkbox"
        role="switch"
        .checked=${Boolean(this.settings?.[setting])}
        ?disabled=${disabled}
        @change=${(e: Event) => this._setSwitch(setting, e)}
      />
    </label>`;
  }
  /* AdwSpinRow */
  private _spinRow(
    setting: 'playlistSize' | 'recentlyListenedLimit',
    title: string,
    subtitle: string,
    { min, max }: { min: number; max: number },
  ) {
    return html`<label class="row">
      ${this._rowText(title, subtitle)}
      <input
        name=${setting}
        type="number"
        inputmode="numeric"
        min=${min}
        max=${max}
        step="1"
        required
        .value=${String(this.settings?.[setting])}
        @change=${(e: Event) => this._setNumber(setting, e)}
      />
    </label>`;
  }
  /* AdwEntryRow / AdwPasswordEntryRow */
  private _entryRow(setting: 'feed', title: string, type: 'url' | 'password') {
    return html`<div class="entry-row">
      <input
        id=${setting}
        name=${setting}
        type=${type}
        placeholder=" "
        spellcheck="false"
        autocomplete="off"
        .value=${this.settings?.[setting] || ''}
        @change=${(e: Event) => this._setText(setting, e)}
      />
      <label for=${setting}>${title}</label>
    </div>`;
  }
  private _propertyRow(title: string, value: unknown) {
    return html`<div class="row property">
      <dt class="row-title">${title}</dt>
      <dd class="row-subtitle">${value ?? '…'}</dd>
    </div>`;
  }
  /* AdwPreferencesGroup. A group that only repeats its page's title has none. */
  private _group(
    id: string,
    title: string,
    content: unknown,
    description?: string,
    className = '',
  ) {
    const header =
      title || description
        ? html`<header class="group-header">
            ${
              title
                ? html`<h3 class="group-title" id="${id}-title">${title}</h3>`
                : nothing
            }
            ${
              description
                ? html`<p class="group-description">${description}</p>`
                : nothing
            }
          </header>`
        : nothing;
    return html`<section
      class="preferences-group ${className}"
      aria-labelledby=${ifDefined(title ? `${id}-title` : undefined)}
    >
      ${header} ${content}
    </section>`;
  }
  private _renderAccounts() {
    const lastFMLinked =
      this.lastFMUsername && this.lastFMUsername !== 'mdb-skipped';
    const listenBrainzLinked =
      this.listenBrainz && this.listenBrainz !== 'skipped';
    return this._group(
      'accounts',
      '',
      html`<div class="boxed-list">
        ${this._actionRow(
          'node-mp3stream',
          this.mp3stream || 'Not connected',
          this.mp3stream
            ? html`<button
                class="btn btn-destructive"
                @click=${this._resetmp3Stream}
              >
                Logout
              </button>`
            : nothing,
        )}
        ${this._actionRow(
          'Last.fm',
          lastFMLinked ? this.lastFMUsername : 'Not linked',
          this.lastFMUsername
            ? html`<button
                class="btn ${lastFMLinked ? 'btn-destructive' : 'btn-primary'}"
                @click=${this._resetLastfM}
              >
                ${lastFMLinked ? 'Unlink' : 'Link'}
              </button>`
            : nothing,
        )}
        ${this._actionRow(
          'ListenBrainz',
          listenBrainzLinked ? this.listenBrainz : 'Not linked',
          this.listenBrainz
            ? html`<button
                class="btn ${
                  listenBrainzLinked ? 'btn-destructive' : 'btn-primary'
                }"
                @click=${this._resetListenBrainz}
              >
                ${listenBrainzLinked ? 'Unlink' : 'Link'}
              </button>`
            : nothing,
        )}
      </div>`,
    );
  }
  /* Shown once Last.fm or ListenBrainz is linked; the source only when
     both are. */
  private _renderHistory() {
    const lastFMLinked =
      !!this.lastFMUsername && this.lastFMUsername !== 'mdb-skipped';
    const listenBrainzLinked =
      !!this.listenBrainz && this.listenBrainz !== 'skipped';
    if (!lastFMLinked && !listenBrainzLinked) return nothing;
    return this._group(
      'history',
      'Listening history',
      html`<div class="boxed-list">
        ${
          lastFMLinked && listenBrainzLinked
            ? html`<label class="row">
                ${this._rowText('Source', 'Read your history from this account')}
                <select
                  name="historySource"
                  @change=${(e: Event) => this._setHistorySource(e)}
                >
                  ${(['lastfm', 'listenbrainz'] as const).map(
                    kind =>
                      html`<option
                        value=${kind}
                        ?selected=${this.settings?.historySource === kind}
                      >
                        ${SOURCE_NAME[kind]}
                      </option>`,
                  )}
                </select>
              </label>`
            : nothing
        }
        <label class="row">
          ${this._rowText('Period to open with')}
          <select
            name="historyPeriod"
            @change=${(e: Event) => this._setHistoryPeriod(e)}
          >
            ${PERIODS.map(
              ({ id, label }) =>
                html`<option
                  value=${id}
                  ?selected=${this.settings?.historyPeriod === id}
                >
                  ${label}
                </option>`,
            )}
          </select>
        </label>
        ${this._switchRow(
          'historyHomePanel',
          'This week on the home page',
          "Show this week's top artist, top album and scrobbles on the home page",
        )}
        ${this._switchRow(
          'historyOnlyOwned',
          'Only your collection',
          'Leave out music that is not in your collection',
        )}
      </div>`,
    );
  }
  private _renderPlayback() {
    return this._group(
      'playback',
      '',
      html`<div class="boxed-list">
        ${this._switchRow(
          'continues',
          'Continuous playback',
          'Start a new playlist when the current one ends',
        )}
        ${this._switchRow(
          'replaygain',
          'ReplayGain',
          'Even out loudness differences between tracks',
        )}
        ${this._switchRow(
          'playliststate',
          'Remember playlist',
          'Resume the playlist when the app starts',
        )}
        ${this._switchRow(
          'followTrack',
          'Follow the playing track',
          'Show the album of the playing track when the track changes',
        )}
        ${this._spinRow(
          'playlistSize',
          'Generated playlist length',
          `Number of tracks, from ${PLAYLIST_SIZE.min} to ${PLAYLIST_SIZE.max}`,
          PLAYLIST_SIZE,
        )}
      </div>`,
    );
  }
  private _renderAppearance() {
    const styles: [Theme, string][] = [
      ['system', 'Follow system'],
      ['light', 'Light'],
      ['dark', 'Dark'],
    ];
    return this._group(
      'appearance',
      '',
      html`<div class="boxed-list">
        <label class="row">
          ${this._rowText('Style')}
          <select name="theme" @change=${(e: Event) => this._setTheme(e)}>
            ${styles.map(
              ([value, label]) =>
                html`<option
                  value=${value}
                  ?selected=${this.settings?.theme === value}
                >
                  ${label}
                </option>`,
            )}
          </select>
        </label>
        ${this._switchRow(
          'dynamicTheme',
          'Dynamic accent colour',
          'Take the accent colour from the album art',
        )}
        ${this._switchRow(
          'browseColumns',
          'Browse with columns',
          'Replace Artists and Albums with columns of artists, albums and tracks',
          false,
          'wide-only',
        )}
        ${this._switchRow(
          'letterBar',
          'Letter bar',
          'Show a bar of letters under the header bar to jump to artists',
          Boolean(this.settings?.browseColumns),
          'wide-only',
        )}
        ${this._switchRow(
          'showNowPlayingInAlbumOverlay',
          'Now playing in album overlay',
          'Show the playing track in the album modal overlay',
        )}
        ${this._spinRow(
          'recentlyListenedLimit',
          'Recently listened',
          'Number of albums on the home page, from 1 to 10',
          RECENTLY_LISTENED_LIMIT,
        )}
      </div>`,
    );
  }
  private _renderNowPlaying() {
    const visual = Boolean(this.settings?.visual);
    return this._group(
      'now-playing',
      'Now playing',
      html`<div class="boxed-list">
        ${this._switchRow(
          'visual',
          'Visualisation',
          'Show a visualisation during playback',
        )}
        ${this._switchRow(
          'classicVis',
          'Classic LED style',
          'Use the classic LED bars for the visualisation',
          !visual,
        )}
        ${this._switchRow(
          'smallArt',
          'Smaller album art',
          'Show smaller album art next to the visualisation',
          !visual,
        )}
      </div>`,
      undefined,
      'now-playing-group',
    );
  }
  private _renderUpcomingReleases() {
    return this._group(
      'releases',
      'Upcoming releases',
      html`<div class="boxed-list">
        ${this._entryRow('feed', 'RSS feed URL', 'url')}
      </div>`,
      'Show upcoming releases from an RSS feed. Leave empty to turn this off.',
    );
  }
  private _renderLibrary() {
    return this._group(
      'library',
      '',
      html`<div class="boxed-list">
        ${this._actionRow(
          'Refresh',
          'Load the latest collection from the server',
          html`<button
            class="btn btn-secondary"
            ?disabled=${!this.stats?.parsingTime}
            @click=${() => this._refreshCollection()}
          >
            Refresh
          </button>`,
        )}
        ${this._actionRow(
          'Rescan',
          'Let the server scan all music files again',
          html`<button
            class="btn btn-secondary"
            ?disabled=${this.isReloading}
            @click=${() => this._reloadCollection()}
          >
            ${this.isReloading ? 'Rescanning…' : 'Rescan'}
          </button>`,
        )}
        ${this._actionRow(
          'Album art cache',
          'Remove all album art stored on this device',
          html`<button
            class="btn btn-destructive"
            @click=${this._clearImageCache}
          >
            Clear
          </button>`,
        )}
      </div>`,
    );
  }
  private _renderStatistics() {
    const { stats } = this;
    return this._group(
      'statistics',
      'Statistics',
      html`<dl class="boxed-list">
        ${this._propertyRow('Artists', stats?.artists)}
        ${this._propertyRow('Albums', stats?.albums)}
        ${this._propertyRow('Tracks', stats?.tracks)}
        ${this._propertyRow('Total playing time', stats?.time)}
        ${this._propertyRow(
          'Time needed to parse',
          stats?.parsingTime ? `${stats.parsingTime} ms` : undefined,
        )}
        ${this._propertyRow('Last updated', stats?.parsed)}
      </dl>`,
    );
  }
  private _renderPage(page: Page) {
    switch (page.id) {
      case 'accounts':
        return html`${this._renderAccounts()} ${this._renderHistory()}`;
      case 'playback':
        return this._renderPlayback();
      case 'appearance':
        return html`${this._renderAppearance()} ${this._renderNowPlaying()}`;
      case 'library':
        return html`${this._renderLibrary()}
          <naming-scheme-preferences></naming-scheme-preferences>
          ${this._renderStatistics()} ${this._renderUpcomingReleases()}`;
      case 'plugins':
        return html`<plugins-preferences></plugins-preferences>`;
    }
  }
  /** Opens the dialog, at the given page if there is one. */
  async show(page?: string) {
    if (isPageId(page)) this.page = page;
    void this._loadAccounts();
    // the Plugins page shows once the server says it has plugin support
    const plugins = this.plugins.value;
    if (plugins?.supported === undefined) void plugins?.refresh();
    this.open = true;
    await this.showModal();
  }
  private _onClose = () => {
    this.open = false;
  };
  private _select(page: PageId) {
    if (page === this.page) return;
    this.page = page;
    if (this.content) this.content.scrollTop = 0;
  }
  /* A tab list: the arrow keys, Home and End move to a page and show it. */
  private _onTabKeydown = (e: KeyboardEvent) => {
    const pages = this.pages;
    const index = pages.findIndex(({ id }) => id === this.page);
    const forward = this.matches(':dir(rtl)') ? 'ArrowLeft' : 'ArrowRight';
    const back = forward === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft';
    const next = {
      [forward]: (index + 1) % pages.length,
      [back]: (index - 1 + pages.length) % pages.length,
      Home: 0,
      End: pages.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    this._select(pages[next].id);
    void this.updateComplete.then(() =>
      this.shadowRoot
        ?.querySelector<HTMLElement>(`#tab-${pages[next].id}`)
        ?.focus(),
    );
  };
  /* The view switcher sits in the header bar on wide screens and in a bar
     at the bottom on phones, as AdwViewSwitcherBar does (settings styles). */
  render() {
    const pages = this.pages;
    const current = pages.find(({ id }) => id === this.page) ?? pages[0];
    return html`<dialog
      id=${DIALOG_ID}
      aria-labelledby="preferences-title"
      closedby="any"
      @close=${this._onClose}
    >
      ${dialogHeader(
        html`<h2 class="dialog-title" id="preferences-title">Preferences</h2>`,
      )}
      <div
        class="switcher"
        role="tablist"
        aria-label="Preferences pages"
        @keydown=${this._onTabKeydown}
      >
        ${pages.map(({ id, title, icon }) => {
          const selected = id === current.id;
          return html`<button
            type="button"
            role="tab"
            id="tab-${id}"
            aria-selected=${selected ? 'true' : 'false'}
            aria-controls="page"
            tabindex=${selected ? 0 : -1}
            ?autofocus=${selected}
            @click=${() => this._select(id)}
          >
            <span class="tab-icon">${icon}</span>
            <span class="tab-label">${title}</span>
          </button>`;
        })}
      </div>
      ${this.open ? html`<update-alert></update-alert>` : nothing}
      <div
        class="dialog-content"
        id="page"
        role="tabpanel"
        aria-labelledby="tab-${current.id}"
      >
        <div class="preferences-page">${this._renderPage(current)}</div>
      </div>
    </dialog>`;
  }
}
