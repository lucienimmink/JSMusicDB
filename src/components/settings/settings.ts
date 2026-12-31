import { clearArt } from '../album-art/art-store';
import { html, nothing } from 'lit';
import { customElement, query, state } from 'lit/decorators.js';
import boxedList from '../../styles/boxed-list';
import buttons from '../../styles/buttons';
import forms from '../../styles/forms';
import dialog from '../../styles/dialog';
import settings from '../../styles/settings';
import {
  pluginContext,
  sessionContext,
  settingsContext,
  targetsContext,
} from '../../services/contexts';
import './collection-preferences';
import './plugins-preferences';
import './naming-scheme-preferences';
import './equalizer-preferences';
import { confirmAction } from '../dialog/alert-dialog';
import { SubpageEvent, type Subpage } from './subpage-event';
import { ServiceConsumer } from '../../services/service-consumer';
import { artService } from '../../services/art-service';
import type { Account } from '../../services/session-service';
import { getLastFMUserName, removeLastFMLink } from '../../utils/lastfm';
import { getListenBrainzUserName } from '../../utils/listenbrainz';
import {
  getLinkedListenBrainzUser,
  isListenBrainzSkipped,
  resetListenBrainzSetUp,
  setLinkedListenBrainzUser,
} from '../../utils/listenbrainz-session';
import { getServer, resetServer } from '../../utils/node-mp3stream';
import { LOCALE } from '../../utils/date';
import { defaultDeviceName, runsAsApp } from '../../utils/device';
import type {
  PlaybackOutputMode,
  PlaybackTarget,
} from '../../api/node-mp3stream/playback';
import type { Contribution } from '../../services/plugin-service';
import type { SkinItem } from '../../services/plugins/contributions';
import {
  DEFAULT_SETTINGS,
  getSettings,
  type Headings,
  PLAYLIST_SIZE,
  RECENTLY_LISTENED_LIMIT,
  type SettingName,
  type Settings,
} from '../../utils/settings';
import { libraryIcon } from '../icons/library';
import { chevronLeftIcon } from '../icons/chevron-left';
import { appearanceIcon } from '../icons/appearance';
import { peopleIcon } from '../icons/people';
import { playIcon } from '../icons/play';
import { pluginIcon } from '../icons/plugin';
import { AppDialog, DIALOG_ID, dialogHeader } from '../dialog/app-dialog';
import '../alerts/update-alert';
import { entryRow } from '../entry-row/entry-row';
import { actionRow, choiceRow, group, numberRow, switchRow } from './rows';

/** Visualizers or skins by key, with their plugin's name when a title is not
 * theirs alone. */
const namesByKey = (
  contributions: Contribution<{ key: string; title: string }>[],
) =>
  Object.fromEntries(
    contributions.map(({ entry, item: { key, title } }) => {
      const shared =
        contributions.filter(({ item }) => item.title === title).length > 1;
      const { name } = entry.plugin.manifest;
      return [key, shared ? `${title} (${name})` : title];
    }),
  );

/**
 * The skins to choose from: modern ones with frosted glass, as the app's own
 * look has, and classic ones. What follows something else comes first. In one
 * list while no skin says which it is.
 */
export const skinChoices = (skins: Contribution<SkinItem>[]) => {
  const names = namesByKey(skins);
  if (!skins.some(({ item }) => item.modern)) {
    return { choices: { '': 'Default', ...names } };
  }
  const those = (which: (item: SkinItem) => boolean) =>
    Object.fromEntries(
      skins
        .filter(({ item }) => which(item))
        .map(({ item }) => [item.key, names[item.key]]),
    );
  const classic = those(item => !!item.address && !item.modern);
  return {
    choices: those(item => !item.address),
    groups: [
      {
        title: 'Modern',
        choices: { '': 'Default', ...those(item => !!item.modern) },
      },
      ...(Object.keys(classic).length
        ? [{ title: 'Classic', choices: classic }]
        : []),
    ],
  };
};

type SwitchSetting = {
  [K in SettingName]: Settings[K] extends boolean ? K : never;
}[SettingName];

const PAGES = [
  { id: 'accounts', title: 'Accounts', icon: peopleIcon },
  { id: 'playback', title: 'Playback', icon: playIcon },
  { id: 'appearance', title: 'Appearance', icon: appearanceIcon },
  { id: 'library', title: 'Library', icon: libraryIcon },
  // only when the server has plugin support (see pages)
  { id: 'plugins', title: 'Plugins', icon: pluginIcon },
] as const;
type Page = (typeof PAGES)[number];
type PageId = Page['id'];
const NUMBER = new Intl.NumberFormat(LOCALE);
const PAUSE_DATE = new Intl.DateTimeFormat(LOCALE, {
  day: 'numeric',
  month: 'long',
});
const isPageId = (id: unknown): id is PageId =>
  PAGES.some(page => page.id === id);

/* Where the visualisation and the column browser show: below these,
   their settings are greyed out, with a note. */
const NOW_PLAYING_WIDE = '(min-width: 768px)';
const BROWSE_WIDE = '(min-width: 1024px)';
const NEEDS_WIDER = 'Needs a wider window';

/**
 * AdwPreferencesDialog: the preferences as a dialog over the current view,
 * with a view switcher for its pages. show() opens it, at a page if given.
 * A page can open sub-pages (SubpageEvent): the header then shows their
 * title and a back button, in place of the tabs.
 */
@customElement('preferences-dialog')
export class PreferencesDialog extends AppDialog {
  @state()
  page: PageId = PAGES[0].id;
  @state()
  private open = false;
  /** The sub-page that is open, from Plugins, Naming scheme or Equalizer. */
  @state()
  private subpage: Subpage | null = null;
  /** Whether a page was chosen, where a skin starts with a list of them. */
  @state()
  private picked = false;
  @query('.dialog-content')
  private content?: HTMLElement;
  @state()
  settings: Settings = { ...DEFAULT_SETTINGS };
  /** Whether the window is wide enough for the visualisation, and for the
   * column browser. */
  @state()
  private wide = { nowPlaying: true, browse: true };
  private stopWatchingWidth?: () => void;
  private stopWatchingArt?: () => void;
  @state()
  lastFMUsername: string | null = '';
  /** The linked user, 'skipped', or null while not set up. */
  @state()
  listenBrainz: string | null = null;
  @state()
  mp3stream: string | null = '';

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
  /** The DAC players, to choose how they use their device. */
  private readonly targets = new ServiceConsumer(
    this,
    targetsContext,
    (targets, signal) => {
      targets.on('targets-change', () => this.requestUpdate(), { signal });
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
  constructor() {
    super();
    void this._loadAccounts();
  }
  connectedCallback() {
    super.connectedCallback();
    const queries = [NOW_PLAYING_WIDE, BROWSE_WIDE].map(query =>
      window.matchMedia(query),
    );
    const update = () =>
      (this.wide = {
        nowPlaying: queries[0].matches,
        browse: queries[1].matches,
      });
    update();
    for (const list of queries) list.addEventListener('change', update);
    this.stopWatchingArt = artService.on('change', () => this.requestUpdate());
    this.stopWatchingWidth = () => {
      for (const list of queries) list.removeEventListener('change', update);
    };
  }
  disconnectedCallback() {
    this.stopWatchingWidth?.();
    this.stopWatchingArt?.();
    super.disconnectedCallback();
  }
  private async _loadAccounts() {
    // together, so the rows change once
    const [settings, lastFMUsername, server] = await Promise.all([
      getSettings(),
      getLastFMUserName(),
      getServer(),
    ]);
    this.settings = settings;
    this.lastFMUsername = lastFMUsername ?? null;
    this.mp3stream = server ?? null;
    void this._loadListenBrainz(settings.listenbrainzToken);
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
  private _setText(prop: 'feed' | 'deviceName', e: Event) {
    const input = e.target as HTMLInputElement;
    if (!input.checkValidity()) return;
    return this._save(prop, input.value.trim());
  }
  /** Closes the dialog: the app goes on to the sign-in page of the account. */
  private _accountChanged(account: Account) {
    this.close();
    this.session.value?.changed(account);
  }
  private async _resetmp3Stream() {
    const confirmed = await confirmAction({
      heading: 'Log out?',
      body: 'You need to sign in to your node-mp3stream server again to play your music.',
      action: 'Log out',
    });
    if (!confirmed) return;
    await resetServer();
    this.mp3stream = null;
    this._accountChanged('mp3stream');
  }
  private async _resetLastfM() {
    // not linked yet: the button links, nothing to ask
    const linked = this.lastFMUsername && this.lastFMUsername !== 'mdb-skipped';
    if (
      linked &&
      !(await confirmAction({
        heading: 'Unlink Last.fm?',
        body: 'Tracks are no longer scrobbled to Last.fm, and your loved tracks no longer show.',
        action: 'Unlink',
      }))
    ) {
      return;
    }
    await removeLastFMLink();
    this.lastFMUsername = null;
    this._accountChanged('lastfm');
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
    const linked = this.listenBrainz && this.listenBrainz !== 'skipped';
    if (
      linked &&
      !(await confirmAction({
        heading: 'Unlink ListenBrainz?',
        body: 'Tracks are no longer submitted to ListenBrainz, and your Weekly Jams no longer show.',
        action: 'Unlink',
      }))
    ) {
      return;
    }
    await this._save('listenbrainzToken', '');
    await resetListenBrainzSetUp();
    this.listenBrainz = null;
    this._accountChanged('listenbrainz');
  }
  private async _clearImageCache() {
    const confirmed = await confirmAction({
      heading: 'Clear the album art cache?',
      body: 'All album art stored on this device is removed, and downloaded again when it shows.',
      action: 'Clear',
    });
    if (confirmed) await clearArt();
  }
  private _setNumber(prop: 'playlistSize' | 'recentlyListenedLimit', e: Event) {
    const input = e.target as HTMLInputElement;
    if (!input.checkValidity() || input.value === '') return;
    return prop === 'playlistSize'
      ? this._save(prop, input.valueAsNumber)
      : this._save(prop, input.value);
  }
  /* rows bound to the app's settings: see ./rows */
  private _switchRow(
    setting: SwitchSetting,
    title: string,
    subtitle?: string,
    disabled = false,
    className = '',
  ) {
    return switchRow({
      name: setting,
      title,
      subtitle,
      disabled,
      className,
      checked: Boolean(this.settings?.[setting]),
      onChange: e => this._setSwitch(setting, e),
    });
  }
  private _spinRow(
    setting: 'playlistSize' | 'recentlyListenedLimit',
    title: string,
    subtitle: string,
    { min, max }: { min: number; max: number },
  ) {
    return numberRow({
      name: setting,
      title,
      subtitle,
      min,
      max,
      step: 1,
      numeric: true,
      value: this.settings?.[setting],
      onChange: e => this._setNumber(setting, e),
    });
  }
  private _entryRow(
    setting: 'feed' | 'deviceName',
    title: string,
    type: 'text' | 'url' | 'password',
    maxLength?: number,
  ) {
    return entryRow({
      id: setting,
      label: title,
      type,
      ...(maxLength !== undefined && { maxLength }),
      value: this.settings?.[setting] || '',
      onChange: e => this._setText(setting, e),
    });
  }
  private _renderAccounts() {
    const lastFMLinked =
      this.lastFMUsername && this.lastFMUsername !== 'mdb-skipped';
    const listenBrainzLinked =
      this.listenBrainz && this.listenBrainz !== 'skipped';
    return group(
      'accounts',
      '',
      html`<div class="boxed-list">
        ${actionRow(
          'node-mp3stream',
          this.mp3stream || 'Not connected',
          this.mp3stream
            ? html`<button
                class="btn btn-destructive"
                @click=${this._resetmp3Stream}
              >
                Log out
              </button>`
            : nothing,
        )}
        ${actionRow(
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
        ${actionRow(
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
  /* What the home page shows. */
  private _renderHome() {
    return group(
      'home',
      'Home page',
      html`<div class="boxed-list">
        ${this._spinRow(
          'recentlyListenedLimit',
          'Recently listened',
          'Number of tracks on the home page, from 1 to 10',
          RECENTLY_LISTENED_LIMIT,
        )}
      </div>`,
    );
  }
  /** What picks the next playlist, once a plugin can. */
  private _renderContinuesWith() {
    const providers = this.plugins.value?.queueProviders() ?? [];
    if (!providers.length) return nothing;
    const choices = { '': 'More of the same', ...namesByKey(providers) };
    const { continuesWith } = this.settings;
    return choiceRow<string>({
      name: 'continuesWith',
      title: 'Continue with',
      subtitle: 'What follows when a playlist ends',
      value: Object.hasOwn(choices, continuesWith) ? continuesWith : '',
      choices,
      disabled: !this.settings.continues,
      onChange: key => void this._save('continuesWith', key),
    });
  }
  private _renderPlayback() {
    return group(
      'playback',
      '',
      html`<div class="boxed-list">
        ${this._switchRow(
          'continues',
          'Continuous playback',
          'Start a new playlist when the current one ends',
        )}
        ${this._renderContinuesWith()}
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
  /** Playing on other devices, and being played on from them: that is for the installed app only. */
  /** A DAC player that can have its DAC to itself or share it. */
  private _renderOutput({ id, name, available, output }: PlaybackTarget) {
    const mode = output?.mode ?? 'shared';
    return choiceRow<PlaybackOutputMode>({
      name: `output-${id}`,
      title: name,
      subtitle: !available
        ? 'Not available'
        : (output?.problem ??
          (mode === 'exclusive'
            ? 'Gets every bit as it is; other programs can’t use it while it plays'
            : 'Other programs can use it too, and it can have your equalizer')),
      value: mode,
      choices: { exclusive: 'Exclusive', shared: 'Shared' },
      disabled: !available || this.targets.value?.switchingId !== undefined,
      onChange: chosen => void this.targets.value?.setOutputMode(id, chosen),
    });
  }
  private _renderPlayOn() {
    const isApp = runsAsApp();
    const players = (this.targets.value?.targets ?? []).filter(
      ({ output }) => output?.canSwitch,
    );
    return group(
      'play-on',
      'Play on',
      html`<div class="boxed-list">
        ${this._switchRow(
          'playOn',
          'Play on other devices',
          isApp
            ? 'Play on speakers, TVs and your other devices, and follow what those play'
            : 'Play on the speakers and TVs of your network',
        )}
        ${
          isApp
            ? html`${this._switchRow(
                'playHere',
                'Play here from other devices',
                'Your other devices can play music in this app, and see and control what it plays',
              )}
              ${this._entryRow('deviceName', "This device's name", 'text', 100)}`
            : nothing
        }
        ${players.map(player => this._renderOutput(player))}
      </div>`,
      isApp
        ? `Your other devices list this one by its name; without one, as ${defaultDeviceName()}.`
        : undefined,
    );
  }
  private _renderAppearance() {
    const skins = this.plugins.value?.skins() ?? [];
    const chosen = skins.find(({ item }) => item.key === this.settings?.skin);
    return group(
      'appearance',
      '',
      html`<div class="boxed-list">
        ${
          skins.length
            ? choiceRow({
                name: 'skin',
                title: 'Skin',
                subtitle: 'The look of the app, on this device',
                value: chosen?.item.key ?? '',
                ...skinChoices(skins),
                onChange: key => void this._save('skin', key),
              })
            : nothing
        }
        ${this._switchRow(
          'dynamicTheme',
          'Dynamic accent colour',
          'Take the accent colour from the album art',
        )}
      </div>`,
    );
  }
  /* How you move around. The first two need a wide window: on a narrower one
     they are greyed out, with a note, as libadwaita does with what does not
     apply. */
  private _renderLayout() {
    const wide = this.wide.browse;
    const note = (text: string) => (wide ? text : `${text}. ${NEEDS_WIDER}`);
    return group(
      'layout',
      'Layout',
      html`<div class="boxed-list">
        ${this._switchRow(
          'browseColumns',
          'Browse with columns',
          note(
            'Replace Artists and Albums with columns of artists, albums and tracks',
          ),
          !wide,
        )}
        ${this._switchRow(
          'letterBar',
          'Letter bar',
          note('Show a bar of letters under the header bar to jump to artists'),
          !wide || Boolean(this.settings?.browseColumns),
        )}
        ${choiceRow<Headings>({
          name: 'headings',
          title: 'Headings in lists',
          subtitle: 'What they do while you scroll. A skin has its own default',
          value: this.settings?.headings ?? '',
          choices: {
            '': 'Default',
            sticky: 'Stay in sight',
            scroll: 'Scroll along',
          },
          onChange: value => void this._save('headings', value),
        })}
      </div>`,
    );
  }
  private _renderNowPlaying() {
    const visualizers = this.plugins.value?.nowPlayingVisualizers() ?? [];
    const some = visualizers.length > 0;
    const visual = some && Boolean(this.settings?.visual);
    const wide = this.wide.nowPlaying;
    const note = (text: string) => {
      if (!some) return `${text}. Needs a visualizer plugin`;
      return wide ? text : `${text}. ${NEEDS_WIDER}`;
    };
    return group(
      'now-playing',
      'Now playing',
      html`<div class="boxed-list">
        ${this._switchRow(
          'showNowPlayingInAlbumOverlay',
          'In the album overlay',
          'Show the playing track in the album modal overlay',
        )}
        ${this._switchRow(
          'visual',
          'Visualisation',
          note('Show a visualisation during playback'),
          !wide || !some,
        )}
        ${
          visualizers.length > 1
            ? choiceRow({
                name: 'visualizer',
                title: 'Visualizer',
                subtitle: note('What the visualisation looks like'),
                value:
                  this.plugins.value?.visualizer(this.settings.visualizer)?.item
                    .key ?? '',
                choices: namesByKey(visualizers),
                disabled: !wide || !visual,
                onChange: key => void this._save('visualizer', key),
              })
            : nothing
        }
        ${this._switchRow(
          'smallArt',
          'Smaller album art',
          note('Show smaller album art next to the visualisation'),
          !wide || !visual,
        )}
      </div>`,
    );
  }
  private _renderUpcomingReleases() {
    return group(
      'releases',
      'Upcoming releases',
      html`<div class="boxed-list">
        ${this._entryRow('feed', 'Feed URL', 'url')}
      </div>`,
      'Show new releases by artists in your collection, from an RSS or Atom feed such as listenbrainz.org/syndication-feed/user/your-name/fresh-releases. Leave empty to turn this off.',
    );
  }
  /** How far the preparation of all art is, or what it is for. */
  private _artSubtitle() {
    const { progress, pausedUntil } = artService;
    if (pausedUntil)
      return `Not available until ${PAUSE_DATE.format(pausedUntil)}: the service that resizes the art is at its limit`;
    if (!progress)
      return 'Find and resize the art of all artists and albums beforehand, so it shows sooner';
    return progress.total
      ? `${NUMBER.format(progress.done)} of ${NUMBER.format(progress.total)}`
      : 'Preparing…';
  }
  private _renderDevice() {
    const preparing = !!artService.progress;
    return group(
      'device',
      'This device',
      html`<div class="boxed-list">
        ${actionRow(
          'Prepare album art',
          this._artSubtitle(),
          html`<button
            type="button"
            class="btn btn-secondary prepare-art"
            ?disabled=${!!artService.pausedUntil}
            @click=${() =>
              preparing ? artService.stop() : void artService.prepare()}
          >
            ${preparing ? 'Stop' : 'Prepare'}
          </button>`,
        )}
        ${actionRow(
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
  private _renderPage(page: Page) {
    switch (page.id) {
      case 'accounts':
        return html`${this._renderAccounts()} ${this._renderUpcomingReleases()}`;
      case 'playback':
        return html`${this._renderPlayback()} ${this._renderPlayOn()}
          <equalizer-preferences></equalizer-preferences>`;
      case 'appearance':
        return html`${this._renderAppearance()} ${this._renderLayout()}
        ${this._renderNowPlaying()} ${this._renderHome()}`;
      case 'library':
        return html`<collection-preferences></collection-preferences>
          <naming-scheme-preferences></naming-scheme-preferences>
          ${this._renderDevice()}`;
      case 'plugins':
        return html`<plugins-preferences></plugins-preferences>`;
    }
  }
  /**
   * As AdwViewStack does, every page is there while the dialog is open, and
   * one shows: what a page asks the server is there before its tab is chosen,
   * so it does not change under the user.
   */
  private _renderPanel(page: Page, shown: boolean) {
    return html`<div class="preferences-page" ?hidden=${!shown}>
      ${shown || this.open ? this._renderPage(page) : nothing}
    </div>`;
  }
  /** Opens the dialog, at the given page if there is one. */
  async show(page?: string) {
    // it opens at a tab, not at a sub-page left open last time
    this.subpage?.close();
    this.subpage = null;
    if (isPageId(page)) this.page = page;
    this.picked = isPageId(page);
    void this._loadAccounts();
    // the Plugins page shows once the server says it has plugin support
    const plugins = this.plugins.value;
    if (plugins?.supported === undefined) void plugins?.refresh();
    this.open = true;
    await this.showModal();
    this._orientTabs();
  }
  protected override goBack() {
    if (!this.subpage && this.picked && this._startsWithList()) {
      this._backToList();
      return true;
    }
    this.subpage?.back();
    return !!this.subpage;
  }
  private _onClose = () => {
    this.open = false;
  };
  /**
   * A sub-page opened, changed or closed. Into a deeper one, the back button
   * gets the focus; going back, the part that opened it gives the focus to
   * the row that was used.
   */
  private _onSubpage = (event: SubpageEvent) => {
    const deeper = (event.subpage?.depth ?? 0) > (this.subpage?.depth ?? 0);
    this.subpage = event.subpage;
    if (this.content) this.content.scrollTop = 0;
    if (!deeper) return;
    void this.updateComplete.then(() =>
      this.shadowRoot?.querySelector<HTMLElement>('.back-button')?.focus(),
    );
  };
  private _renderTitle() {
    const { subpage } = this;
    if (!subpage) {
      return html`<h2 class="dialog-title" id="preferences-title">
        <span class="all-pages">Preferences</span>
        <span class="this-page"
          >${PAGES.find(({ id }) => id === this.page)?.title}</span
        >
      </h2>`;
    }
    return html`<h2 class="dialog-title subpage-title" id="preferences-title">
      <span>${subpage.title}</span>
      ${
        subpage.subtitle
          ? html`<span class="subtitle">${subpage.subtitle}</span>`
          : nothing
      }
    </h2>`;
  }
  private _renderBack() {
    if (!this.subpage && !this.picked) return nothing;
    // from a page to the list of them, only where there is one (CSS)
    const toList = !this.subpage;
    return html`<button
      type="button"
      class="header-button back-button ${toList ? 'to-list' : ''}"
      aria-label="Back"
      title="Back"
      @click=${() => (toList ? this._backToList() : this.subpage?.back())}
    >
      <span class="flip">${chevronLeftIcon}</span>
    </button>`;
  }
  /** Whether the pages are a list to start with, which the skin and the width
   * of the window decide (--starts-with-list in the settings styles). */
  private _startsWithList() {
    if (!this.dialog) return false;
    const style = getComputedStyle(this.dialog);
    return style.getPropertyValue('--starts-with-list').trim() === '1';
  }
  private _backToList() {
    this.picked = false;
    this._focusTab(this.page);
  }
  private _focusTab(page: PageId) {
    void this.updateComplete.then(() =>
      this.shadowRoot?.querySelector<HTMLElement>(`#tab-${page}`)?.focus(),
    );
  }
  /** A click on a page: from the list of them, the back button is next. */
  private _pick(page: PageId) {
    const fromList = !this.picked && this._startsWithList();
    this._select(page);
    this.picked = true;
    if (!fromList) return;
    if (this.content) this.content.scrollTop = 0;
    void this.updateComplete.then(() =>
      this.shadowRoot?.querySelector<HTMLElement>('.back-button')?.focus(),
    );
  }
  private _select(page: PageId) {
    // a list along the side stays beside a sub-page: this leaves it
    this.subpage?.close();
    this.subpage = null;
    if (page === this.page) return;
    this.page = page;
    if (this.content) this.content.scrollTop = 0;
  }
  /** Whether the tabs are a list along the side, which the skin decides. */
  private _tabsAreVertical = (tabs: Element) =>
    getComputedStyle(tabs).flexDirection === 'column';
  private _orientTabs = () => {
    const tabs = this.shadowRoot?.querySelector('.switcher');
    if (!tabs) return;
    tabs.ariaOrientation = this._tabsAreVertical(tabs)
      ? 'vertical'
      : 'horizontal';
  };
  /* A tab list: the arrow keys, Home and End move to a page and show it. */
  private _onTabKeydown = (e: KeyboardEvent) => {
    const pages = this.pages;
    // in the list the arrows only move along it; Enter opens a page
    const list = !this.picked && this._startsWithList();
    const at = list ? (e.target as Element).closest('[role=tab]')?.id : '';
    const index = pages.findIndex(({ id }) =>
      list ? at === `tab-${id}` : id === this.page,
    );
    const keys = this._tabsAreVertical(e.currentTarget as HTMLElement)
      ? ['ArrowUp', 'ArrowDown']
      : ['ArrowLeft', 'ArrowRight'];
    const [back, forward] =
      keys[0] === 'ArrowLeft' && this.matches(':dir(rtl)')
        ? keys.reverse()
        : keys;
    const next = {
      [forward]: (index + 1) % pages.length,
      [back]: (index - 1 + pages.length) % pages.length,
      Home: 0,
      End: pages.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    if (!list) this._select(pages[next].id);
    this._focusTab(pages[next].id);
  };
  /* The view switcher sits in the header bar on wide screens, or where the
     skin has it, and in a bar at the bottom on phones, as AdwViewSwitcherBar
     does (settings styles). */
  render() {
    const pages = this.pages;
    const current = pages.find(({ id }) => id === this.page) ?? pages[0];
    return html`<dialog
      id=${DIALOG_ID}
      aria-labelledby="preferences-title"
      closedby="any"
      ?data-picked=${this.picked}
      @close=${this._onClose}
    >
      ${dialogHeader(this._renderTitle(), this._renderBack())}
      <div
        class="switcher"
        role="tablist"
        aria-label="Preferences pages"
        @focusin=${this._orientTabs}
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
            @click=${() => this._pick(id)}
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
        @preferences-subpage=${this._onSubpage}
      >
        ${pages.map(page => this._renderPanel(page, page === current))}
      </div>
    </dialog>`;
  }
}
