import { css, html, LitElement, nothing } from 'lit';
import { customElement, query, state } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import {
  NodeMp3StreamApiError,
  pluginProblems,
  type PluginSetting,
} from '../../api/node-mp3stream/index.js';
import { pluginContext } from '../../services/contexts';
import type {
  PluginEntry,
  PluginService,
  PluginStatus,
} from '../../services/plugin-service';
import { ServiceConsumer } from '../../services/service-consumer';
import boxedList from '../../styles/boxed-list';
import buttons from '../../styles/buttons';
import expander from '../../styles/expander';
import forms from '../../styles/forms';
import settings from '../../styles/settings';
import statusPage from '../../styles/status-page';
import { chevronRightIcon } from '../icons/chevron-right';
import { announceSubpage, type Subpage } from './subpage-event';
import { pluginIcon } from '../icons/plugin';
import { ToastEvent } from '../toast/toast-event';
import { confirmAction } from '../dialog/alert-dialog';
import type { SettingValue } from '../../plugins/api.js';
import { entryRow } from '../entry-row/entry-row';
import { numberRow, rowText, switchRow } from './rows';
import { newestPlugins, type PluginZip } from '../../utils/plugin-zip';
import { isNewer } from '../../plugins/semver';

const STATUS: Record<PluginStatus, string> = {
  off: 'Turned off on the server',
  'device-off': 'Turned off on this device',
  incompatible: 'Needs another version of JSMusicDB',
  idle: 'Waiting to load',
  loading: 'Loading…',
  active: 'Running',
  failed: 'Failed to load',
};

/** The groups of the overview, in order. */
const TYPES = [
  ['skins', 'Skins'],
  ['visualizers', 'Visualizers'],
  ['now-playing', 'Now playing and sound'],
  ['playlists', 'Playlists and queue'],
  ['listening', 'Listening history'],
  ['collection', 'Collection and album art'],
  ['other', 'Other'],
] as const;

/**
 * What type of plugin it is: by where it shows, and what it may do. A skin is
 * not in the manifest: a plugin adds it when it runs. One that does not run
 * goes by its description, so that it keeps its place when it is turned on.
 * Their repository has the same types (scripts/plugins.mjs).
 */
const typeOf = (
  entry: PluginEntry,
  skins: Set<PluginEntry>,
): (typeof TYPES)[number][0] => {
  const {
    contributes = {},
    description = '',
    permissions = [],
  } = entry.plugin.manifest;
  if (contributes.nowPlayingVisualizers?.length) return 'visualizers';
  const isSkin =
    entry.status === 'active'
      ? skins.has(entry)
      : /\bskins?\b/i.test(description);
  if (isSkin) return 'skins';
  const adds = (...points: (keyof typeof contributes)[]) =>
    points.some(point => contributes[point]?.length);
  const may = (...names: string[]) =>
    names.some(name => permissions.includes(name));
  // an example that shows everywhere has no place of its own
  const places = Object.keys(contributes).filter(
    point => point !== 'settings' && point !== 'settingsPages',
  );
  if (places.length > 3) return 'other';
  if (may('queue:provide') || adds('playlistSources', 'trackActions'))
    return 'playlists';
  if (
    may('accounts:read', 'lastfm:scrobble', 'listenbrainz:submit') ||
    /\bscrobbl/i.test(description)
  )
    return 'listening';
  if (may('equalizer:write') || adds('nowPlayingActions', 'nowPlayingOverlays'))
    return 'now-playing';
  if (
    may('art:provide', 'releases:provide', 'library:read') ||
    adds('artistActions', 'albumActions')
  )
    return 'collection';
  return 'other';
};

/** One plugin by its name, more by their number. */
const count = (zips: PluginZip[]) =>
  zips.length === 1 ? zips[0].name : `${zips.length} plugins`;

const failure = (error: unknown, fallback: string) => {
  if (error instanceof NodeMp3StreamApiError && error.status === 403) {
    return 'Your account may not manage plugins';
  }
  if (error instanceof NodeMp3StreamApiError && error.status === 409) {
    return 'This version of the plugin is installed already';
  }
  if (error instanceof NodeMp3StreamApiError && error.status === 413) {
    return 'The plugin is too large';
  }
  return fallback;
};

/**
 * Preferences › Plugins: an overview of the server's plugins with their
 * status, and a sub-page per plugin with its switches and settings, from
 * which a plugin's own settings pages open as sub-pages too. The dialog's
 * header shows their title and back button (SubpageEvent). Anyone can turn a plugin off on their
 * own device; accounts that may manage plugins can also install, turn on for
 * everyone and remove.
 */
@customElement('plugins-preferences')
export class PluginsPreferences extends LitElement {
  /** The problems the server found in the last zips, to fix them all. */
  @state()
  private problems: string[] = [];
  @state()
  private installing = false;
  /** The plugin whose page is open, when one is. */
  @state()
  private detail: string | undefined;
  /** A plugin's own settings page, opened from its page. */
  @state()
  private openPage: { plugin: string; page: string } | undefined;
  /** What gets focus once the page has changed, so the keyboard stays put. */
  private focusNext: string | undefined;
  @state()
  private pageError = '';
  @query('.plugin-settings-page')
  private pageOutlet?: HTMLElement;
  /** The groups of the overview that are open: none at first. They stay so
   *  behind a plugin's page. */
  private readonly openGroups = new Set<string>();
  /** The sub-page last announced to the dialog. */
  private announced: string | undefined;

  static styles = [
    buttons,
    forms,
    boxedList,
    expander,
    settings,
    statusPage,
    css`
      :host {
        display: contents;
      }
      /* a file picker that looks like a button: the label is the button */
      .file-button input {
        position: absolute;
        width: 1px;
        height: 1px;
        opacity: 0;
      }
      .file-button:has(input:focus-visible) {
        outline: 2px solid var(--primary);
        outline-offset: 2px;
      }
      .install-buttons {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 0.5rem;
      }
      /* no plugins yet: a status page in the dialog, not a whole page */
      .status-page {
        min-height: 0;
        padding-block: 1.5rem;
      }
      .status-icon {
        width: 96px;
        height: 96px;
        margin-bottom: 0.5rem;
      }
      .problems {
        margin: 0;
        padding: 0.75rem 1rem 0.75rem 2rem;
        color: var(--error-color);
      }
      .error-text {
        color: var(--error-color);
      }
      /* a group of the overview, as an AdwExpanderRow */
      .group-row h3 {
        flex: 1 1 auto;
        margin: 0;
        font-size: inherit;
        font-weight: var(--strong-weight);
      }
      details > .row:not(summary) {
        border-top: 1px solid var(--border-colour);
      }
      .group-count {
        font-weight: 400;
        opacity: var(--dim-opacity);
      }
      /* a plugin's icon in the overview, in the text colour */
      .plugin-icon,
      .plugin-row > svg:first-child {
        flex: none;
        width: 24px;
        height: 24px;
        opacity: 1;
      }
      .plugin-icon {
        background: currentColor;
        mask: var(--plugin-icon) center / contain no-repeat;
      }
      .status-failed {
        color: var(--error-color);
      }
    `,
  ];

  private readonly plugins = new ServiceConsumer(
    this,
    pluginContext,
    (plugins, signal) => {
      plugins.on('change', () => this.requestUpdate(), { signal });
      void plugins.refresh();
    },
  );

  private toast(message: string) {
    this.dispatchEvent(new ToastEvent(message));
  }

  private async _install(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const plugins = this.plugins.value;
    if (!file || !plugins) return;
    this.problems = [];
    this.installing = true;
    try {
      const plugin = await plugins.install(file);
      this.toast(
        plugin.enabled
          ? `${plugin.manifest.name} was updated`
          : `${plugin.manifest.name} was installed. Turn it on for everyone to use it.`,
      );
    } catch (error) {
      console.error('Unable to install plugin:', error);
      this.problems = pluginProblems(error);
      this.toast(failure(error, 'The plugin was not installed'));
    } finally {
      this.installing = false;
    }
  }

  /* Every plugin in a folder and its subfolders. One that is installed is
     updated when the folder has a newer version; the same or a lower version
     is skipped. New ones are only installed after asking. */
  private async _installFolder(event: Event) {
    const input = event.target as HTMLInputElement;
    const files = [...(input.files ?? [])];
    input.value = '';
    const plugins = this.plugins.value;
    if (!files.length || !plugins) return;
    this.problems = [];
    this.installing = true;
    try {
      const found = await newestPlugins(files);
      if (!found.length) {
        this.toast('There are no plugin zips in this folder');
        return;
      }
      const updates: PluginZip[] = [];
      const added: PluginZip[] = [];
      for (const zip of found) {
        const installed = plugins.entry(zip.id)?.plugin.manifest.version;
        if (installed === undefined) added.push(zip);
        else if (isNewer(zip.version, installed)) updates.push(zip);
      }
      const updated = await this._installAll(updates);
      const install =
        added.length > 0 &&
        (await confirmAction({
          heading:
            added.length === 1
              ? `Install ${added[0].name} too?`
              : `Install ${added.length} new plugins too?`,
          body: `Not on the server yet: ${added.map(({ name }) => name).join(', ')}. A new plugin stays off until you turn it on.`,
          action: 'Install',
          suggested: true,
        }));
      const installed = install ? await this._installAll(added) : [];
      const done = [
        ...(updated.length ? [`${count(updated)} updated`] : []),
        ...(installed.length ? [`${count(installed)} installed`] : []),
      ];
      if (done.length) this.toast(done.join(', '));
      else if (this.problems.length) this.toast('No plugins were updated');
      else this.toast('The installed plugins are up to date');
    } finally {
      this.installing = false;
    }
  }

  /** Uploads zips one by one, and gives those that the server took. */
  private async _installAll(zips: PluginZip[]) {
    const done: PluginZip[] = [];
    for (const zip of zips) {
      try {
        await this.plugins.value?.install(zip.file);
        done.push(zip);
      } catch (error) {
        console.error(`Unable to install ${zip.id}:`, error);
        const problems = pluginProblems(error);
        if (!problems.length) {
          problems.push(failure(error, 'The plugin was not installed'));
        }
        this.problems = [
          ...this.problems,
          ...problems.map(problem => `${zip.name}: ${problem}`),
        ];
      }
    }
    return done;
  }

  private async _setEnabled(entry: PluginEntry, event: Event) {
    const input = event.target as HTMLInputElement;
    const { id, name } = entry.plugin.manifest;
    try {
      await this.plugins.value?.setEnabled(id, input.checked);
    } catch (error) {
      console.error(`Unable to switch ${id}:`, error);
      input.checked = !input.checked;
      this.toast(failure(error, `${name} could not be switched`));
    }
  }

  private async _remove(entry: PluginEntry) {
    const { id, name } = entry.plugin.manifest;
    const remove = await confirmAction({
      heading: `Remove ${name}?`,
      body: 'It is removed from the server, for everyone who uses it.',
      action: 'Remove',
    });
    if (!remove) return;
    try {
      await this.plugins.value?.remove(id);
      this.toast(`${name} was removed`);
    } catch (error) {
      console.error(`Unable to remove ${id}:`, error);
      this.toast(failure(error, `${name} could not be removed`));
    }
  }

  private _setOnThisDevice(entry: PluginEntry, event: Event) {
    const { checked } = event.target as HTMLInputElement;
    void this.plugins.value?.setOnThisDevice(entry.plugin.manifest.id, checked);
  }

  private _setSetting(id: string, setting: PluginSetting, event: Event) {
    const input = event.target as HTMLInputElement | HTMLSelectElement;
    if (input instanceof HTMLInputElement && !input.checkValidity()) return;
    let value: SettingValue;
    switch (setting.type) {
      case 'boolean':
        value = (input as HTMLInputElement).checked;
        break;
      case 'number':
        if (input.value === '') return;
        value = (input as HTMLInputElement).valueAsNumber;
        break;
      default:
        value = input.value;
    }
    void this.plugins.value?.setSetting(id, setting.key, value);
  }

  private _renderSetting(
    plugins: PluginService,
    id: string,
    setting: PluginSetting,
  ) {
    const value = plugins.setting(id, setting.key);
    const name = `${id}-${setting.key}`;
    const change = (event: Event) => this._setSetting(id, setting, event);
    switch (setting.type) {
      case 'boolean':
        return switchRow({
          name,
          title: setting.title,
          subtitle: setting.subtitle,
          checked: Boolean(value),
          onChange: change,
        });
      case 'number':
        return numberRow({
          name,
          title: setting.title,
          subtitle: setting.subtitle,
          min: setting.min,
          max: setting.max,
          step: setting.step ?? 'any',
          value,
          onChange: change,
        });
      case 'choice':
        return html`<label class="row">
          ${rowText(setting.title, setting.subtitle)}
          <select name=${name} @change=${change}>
            ${setting.options.map(
              option =>
                html`<option value=${option} ?selected=${value === option}>
                  ${option}
                </option>`,
            )}
          </select>
        </label>`;
      case 'text':
        return entryRow({
          id: name,
          label: setting.title,
          maxLength: setting.maxLength ?? 1000,
          value: String(value ?? ''),
          onChange: change,
          ...(setting.subtitle && {
            describedby: `${name}-hint`,
            suffix: html`<span class="row-subtitle entry-hint" id="${name}-hint"
              >${setting.subtitle}</span
            >`,
          }),
        });
    }
  }

  private _status(entry: PluginEntry) {
    const { status, error, dev } = entry;
    const text =
      status === 'incompatible'
        ? `Needs JSMusicDB ${entry.plugin.manifest.jsmusicdb}`
        : STATUS[status];
    return html`${text}${dev ? ' (from a dev server)' : ''}${
      error ? html`: <span class="error-text">${error}</span>` : nothing
    }`;
  }

  /** A plugin's row in the overview, which opens its page. */
  private _renderRow(entry: PluginEntry) {
    const { manifest, enabled } = entry.plugin;
    // the server gives no files of a plugin that is off for everyone
    const icon = enabled && manifest.icon;
    return html`<button
      type="button"
      class="row plugin-row"
      data-plugin=${manifest.id}
      @click=${() => this._openDetail(manifest.id)}
    >
      ${
        icon
          ? html`<span
              class="plugin-icon"
              aria-hidden="true"
              style=${styleMap({
                '--plugin-icon': `url("${new URL(icon, entry.base).href.replaceAll('"', '%22')}")`,
              })}
            ></span>`
          : pluginIcon
      }
      ${rowText(
        manifest.name,
        html`<span class=${entry.status === 'failed' ? 'status-failed' : ''}
          >${
            entry.status === 'incompatible'
              ? `Needs JSMusicDB ${manifest.jsmusicdb}`
              : STATUS[entry.status]
          }${entry.dev ? ' (from a dev server)' : ''}</span
        >`,
      )}
      <span class="row-suffix">${chevronRightIcon}</span>
    </button>`;
  }

  /** The plugins by type, as their repository has them: each type closed, with
   *  its number of plugins, unless there is only one. */
  private _renderOverview(plugins: PluginService, list: PluginEntry[]) {
    const skins = new Set(plugins.skins().map(({ entry }) => entry));
    const groups = Map.groupBy(list, entry => typeOf(entry, skins));
    const heading = (title: string, entries: PluginEntry[]) =>
      html`${title} <span class="group-count">(${entries.length})</span>`;
    if (groups.size === 1)
      return html`<section
        class="preferences-group"
        aria-labelledby="plugins-installed-title"
      >
        <header class="group-header">
          <h3 class="group-title" id="plugins-installed-title">
            ${heading('Installed', list)}
          </h3>
        </header>
        <div class="boxed-list">
          ${list.map(entry => this._renderRow(entry))}
        </div>
      </section>`;
    return TYPES.filter(([type]) => groups.has(type)).map(([type, title]) => {
      const entries = groups.get(type)!;
      const failed = entries.filter(({ status }) => status === 'failed').length;
      return html`<section
        class="preferences-group"
        aria-labelledby="plugins-${type}-title"
      >
        <div class="boxed-list">
          <details
            class="expander"
            ?open=${this.openGroups.has(type)}
            @toggle=${({ currentTarget }: Event) => {
              if ((currentTarget as HTMLDetailsElement).open)
                this.openGroups.add(type);
              else this.openGroups.delete(type);
            }}
          >
            <summary class="row group-row">
              <h3 id="plugins-${type}-title">${heading(title, entries)}</h3>
              ${
                failed
                  ? html`<span class="error-text">${failed} failed</span>`
                  : nothing
              }
              <span class="chevron" aria-hidden="true"
                >${chevronRightIcon}</span
              >
            </summary>
            ${entries.map(entry => this._renderRow(entry))}
          </details>
        </div>
      </section>`;
    });
  }
  /** A plugin's page: what it is, where it is on, its settings. */
  private _renderDetail(plugins: PluginService, entry: PluginEntry) {
    const { manifest, enabled } = entry.plugin;
    const { id } = manifest;
    const manage = plugins.canManage && !entry.dev;
    const about = [`Version ${manifest.version}`, manifest.author]
      .filter(Boolean)
      .join(' · ');
    const settingsRows = (manifest.contributes?.settings ?? []).filter(
      setting => !plugins.settingHidden(id, setting.key),
    );
    const pages = plugins.settingsPages(id);
    return html`<section
        class="preferences-group"
        aria-label="About ${manifest.name}"
      >
        ${
          manifest.description
            ? html`<header class="group-header">
                <p class="group-description">${manifest.description}</p>
              </header>`
            : nothing
        }
        <div class="boxed-list">
          <div class="row">
            ${rowText(
              about,
              manifest.homepage?.startsWith('https://')
                ? html`<a
                    href=${manifest.homepage}
                    target="_blank"
                    rel="noopener"
                    >${new URL(manifest.homepage).host}</a
                  >`
                : undefined,
            )}
          </div>
          <div class="row">
            ${rowText('Status', this._status(entry))}
            ${
              entry.status === 'failed'
                ? html`<span class="row-suffix"
                    ><button
                      class="btn btn-secondary"
                      @click=${() => plugins.retry(id)}
                    >
                      Try again
                    </button></span
                  >`
                : nothing
            }
          </div>
          ${
            manifest.permissions?.length
              ? html`<div class="row">
                  ${rowText('Asks for', manifest.permissions.join(', '))}
                </div>`
              : nothing
          }
        </div>
      </section>
      <section class="preferences-group" aria-labelledby="plugin-use-title">
        <header class="group-header">
          <h3 class="group-title" id="plugin-use-title">Turned on</h3>
        </header>
        <div class="boxed-list">
          ${
            manage
              ? html`<label class="row">
                  ${rowText(
                    'For everyone',
                    'Everyone who signs in to this server can use it',
                  )}
                  <input
                    type="checkbox"
                    role="switch"
                    .checked=${enabled}
                    @change=${(event: Event) => this._setEnabled(entry, event)}
                  />
                </label>`
              : nothing
          }
          <label class="row">
            ${rowText('On this device', 'Use this plugin here')}
            <input
              type="checkbox"
              role="switch"
              .checked=${plugins.onThisDevice(id)}
              ?disabled=${!enabled}
              @change=${(event: Event) => this._setOnThisDevice(entry, event)}
            />
          </label>
        </div>
      </section>
      ${
        settingsRows.length || pages.length
          ? html`<section
              class="preferences-group"
              aria-labelledby="plugin-settings-title"
            >
              <header class="group-header">
                <h3 class="group-title" id="plugin-settings-title">Settings</h3>
              </header>
              <div class="boxed-list">
                ${settingsRows.map(setting =>
                  this._renderSetting(plugins, id, setting),
                )}
                ${pages.map(
                  page =>
                    html`<button
                      type="button"
                      class="row"
                      data-page=${page.id}
                      @click=${() => this._openPage(id, page.id)}
                    >
                      ${rowText(page.title, page.subtitle)}
                      <span class="row-suffix">${chevronRightIcon}</span>
                    </button>`,
                )}
              </div>
            </section>`
          : nothing
      }
      ${
        manage
          ? html`<section class="preferences-group" aria-label="Remove">
              <div class="boxed-list">
                <div class="row">
                  ${rowText(
                    'Remove',
                    'Remove it from the server, for everyone',
                  )}
                  <span class="row-suffix"
                    ><button
                      class="btn btn-destructive"
                      @click=${() => this._remove(entry)}
                    >
                      Remove
                    </button></span
                  >
                </div>
              </div>
            </section>`
          : nothing
      }`;
  }

  /* A file picker that looks like a button: the label is the button. */
  private _fileButton(label: string) {
    return html`<label class="btn btn-primary file-button">
      ${this.installing ? 'Installing…' : label}
      <input
        type="file"
        accept=".zip,application/zip"
        ?disabled=${this.installing}
        @change=${this._install}
      />
    </label>`;
  }

  private _folderButton() {
    return html`<label class="btn btn-secondary file-button">
      ${this.installing ? 'Installing…' : 'Choose folder'}
      <input
        type="file"
        webkitdirectory
        ?disabled=${this.installing}
        @change=${this._installFolder}
      />
    </label>`;
  }

  private _renderProblems() {
    return this.problems.length
      ? html`<ul class="problems" aria-label="Problems with the plugin">
          ${this.problems.map(problem => html`<li>${problem}</li>`)}
        </ul>`
      : nothing;
  }

  private _renderInstall() {
    return html`<section
      class="preferences-group"
      aria-labelledby="plugins-install-title"
    >
      <header class="group-header">
        <h3 class="group-title" id="plugins-install-title">Install</h3>
      </header>
      <div class="boxed-list">
        <div class="row">
          ${rowText(
            'Install a plugin',
            'Upload a plugin zip to the server. It stays off until you turn it on.',
          )}
          <span class="row-suffix">${this._fileButton('Choose file')}</span>
        </div>
        <div class="row">
          ${rowText(
            'Update from a folder',
            'Updates the plugins that have a newer zip in the folder or its subfolders.',
          )}
          <span class="row-suffix">${this._folderButton()}</span>
        </div>
        ${this._renderProblems()}
      </div>
    </section>`;
  }

  /* AdwStatusPage: a server with plugin support and no plugins yet. Plugin
     managers get the way to add the first one. */
  private _renderEmpty(canManage: boolean) {
    return html`<div class="status-page">
        <div class="status-icon">${pluginIcon}</div>
        <h3 class="status-title">No plugins yet</h3>
        <p class="status-description">
          ${
            canManage
              ? 'Install a plugin zip to add pages, panels and more for everyone on this server. It stays off until you turn it on.'
              : 'No plugins are turned on on your server. Ask its owner to add some.'
          }
        </p>
        ${
          canManage
            ? html`<div class="install-buttons">
                ${this._fileButton('Install a plugin…')} ${this._folderButton()}
              </div>`
            : nothing
        }
      </div>
      ${canManage ? this._renderProblems() : nothing}`;
  }

  private _openDetail(plugin: string) {
    this.detail = plugin;
  }

  private _closeDetail() {
    const plugin = this.detail;
    this.detail = undefined;
    this.focusNext = `[data-plugin="${CSS.escape(plugin ?? '')}"]`;
  }

  private _openPage(plugin: string, page: string) {
    this.pageError = '';
    this.openPage = { plugin, page };
  }

  private _closePage() {
    const page = this.openPage?.page;
    this.openPage = undefined;
    this.focusNext = `[data-page="${CSS.escape(page ?? '')}"]`;
  }

  /** The plugin whose page is open, while the server still has it. */
  private _detailEntry(plugins: PluginService) {
    return this.detail === undefined ? undefined : plugins.entry(this.detail);
  }

  /** The open page of a plugin, while the plugin still offers it. */
  private _currentPage(plugins: PluginService) {
    const open = this.openPage;
    if (!open) return undefined;
    const page = plugins
      .settingsPages(open.plugin)
      .find(({ id }) => id === open.page);
    return page && { ...page, plugin: open.plugin };
  }

  protected willUpdate() {
    // a page whose plugin stopped closes; a removed plugin's page too
    const plugins = this.plugins.value;
    if (this.openPage && plugins && !this._currentPage(plugins)) {
      this.openPage = undefined;
    }
    if (this.detail !== undefined && plugins && !this._detailEntry(plugins)) {
      this.detail = undefined;
    }
  }

  /** What the dialog's header shows: the open page, or the plugin's. */
  private _subpage(): Subpage | null {
    const plugins = this.plugins.value;
    if (!plugins) return null;
    const close = () => {
      this.openPage = undefined;
      this.detail = undefined;
    };
    const page = this._currentPage(plugins);
    if (page) {
      return {
        title: page.title,
        subtitle: plugins.entry(page.plugin)?.plugin.manifest.name,
        depth: 2,
        back: () => this._closePage(),
        close,
      };
    }
    const detail = this._detailEntry(plugins);
    return detail
      ? {
          title: detail.plugin.manifest.name,
          depth: 1,
          back: () => this._closeDetail(),
          close,
        }
      : null;
  }

  protected async updated() {
    this.announced = announceSubpage(this, this._subpage(), this.announced);
    if (this.focusNext) {
      this.renderRoot.querySelector<HTMLElement>(this.focusNext)?.focus();
      this.focusNext = undefined;
    }
    const plugins = this.plugins.value;
    const outlet = this.pageOutlet;
    const current = plugins && this._currentPage(plugins);
    if (!outlet || !current) return;
    const { element, load } = current.page;
    if (outlet.firstElementChild?.localName === element) return;
    try {
      await load?.();
      if (this.pageOutlet !== outlet) return;
      outlet.replaceChildren(document.createElement(element));
    } catch (error) {
      console.error(`${current.title} failed to load:`, error);
      this.pageError = `${current.title} could not be shown.`;
    }
  }

  /** A plugin's own settings page: its element goes in, once loaded. */
  private _renderPage() {
    return html`${
        this.pageError
          ? html`<p class="error-text">${this.pageError}</p>`
          : nothing
      }
      <div class="plugin-settings-page"></div>`;
  }

  render() {
    const plugins = this.plugins.value;
    if (!plugins) return nothing;
    if (this._currentPage(plugins)) return this._renderPage();
    const detail = this._detailEntry(plugins);
    if (detail) return this._renderDetail(plugins, detail);
    const list = plugins.list();
    return html`
      <section class="preferences-group">
        <header class="group-header">
          <p class="group-description">
            Plugins add to JSMusicDB. They run with the same access as the app,
            including your Last.fm and ListenBrainz accounts, so only use
            plugins from people you trust. What a plugin asks for is not
            enforced.
          </p>
        </header>
      </section>
      ${plugins.canManage && list.length ? this._renderInstall() : nothing}
      ${
        plugins.listError && !list.length
          ? html`<p class="group-description">
              The plugins could not be loaded: ${plugins.listError}
            </p>`
          : nothing
      }
      ${
        plugins.supported === false && !list.length
          ? html`<p class="group-description">
              Your node-mp3stream server does not support plugins yet.
            </p>`
          : plugins.supported && !list.length
            ? this._renderEmpty(plugins.canManage)
            : nothing
      }
      ${list.length ? this._renderOverview(plugins, list) : nothing}
    `;
  }
}
