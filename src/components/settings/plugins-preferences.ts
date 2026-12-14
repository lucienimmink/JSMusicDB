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
import forms from '../../styles/forms';
import settings from '../../styles/settings';
import statusPage from '../../styles/status-page';
import { chevronLeftIcon } from '../icons/chevron-left';
import { chevronRightIcon } from '../icons/chevron-right';
import { pluginIcon } from '../icons/plugin';
import { ToastEvent } from '../toast/toast-event';
import type { SettingValue } from '../../plugins/api.js';

const STATUS: Record<PluginStatus, string> = {
  off: 'Turned off on the server',
  'device-off': 'Turned off on this device',
  incompatible: 'Needs another version of JSMusicDB',
  idle: 'Waiting to load',
  loading: 'Loading…',
  active: 'Running',
  failed: 'Failed to load',
};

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
 * status, and a page per plugin with its switches and settings, from which
 * a plugin's own settings pages open. Anyone can turn a plugin off on their
 * own device; accounts that may manage plugins can also install, turn on for
 * everyone and remove.
 */
@customElement('plugins-preferences')
export class PluginsPreferences extends LitElement {
  /** The problems the server found in the last zip, to fix them all. */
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

  static styles = [
    buttons,
    forms,
    boxedList,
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
      /* a row that opens a plugin's page: AdwActionRow, activatable */
      button.row {
        width: 100%;
        border: 0;
        border-radius: 0;
        background: none;
        color: inherit;
        font: inherit;
        text-align: start;
        cursor: pointer;
        &:hover {
          background-color: var(--hover-bg);
        }
        &:active {
          background-color: var(--active-bg);
        }
        svg {
          width: 16px;
          height: 16px;
          opacity: var(--dim-opacity);
        }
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
      .page-header {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        margin-bottom: 1rem;
        h3 {
          margin: 0;
          font-size: 1.125rem;
        }
        svg {
          width: 16px;
          height: 16px;
        }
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
    if (!confirm(`Remove ${name} from the server, for everyone?`)) return;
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

  private _rowText(title: string, subtitle?: unknown) {
    return html`<span class="row-text">
      <span class="row-title">${title}</span>
      ${
        subtitle ? html`<span class="row-subtitle">${subtitle}</span>` : nothing
      }
    </span>`;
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
        return html`<label class="row">
          ${this._rowText(setting.title, setting.subtitle)}
          <input
            name=${name}
            type="checkbox"
            role="switch"
            .checked=${Boolean(value)}
            @change=${change}
          />
        </label>`;
      case 'number':
        return html`<label class="row">
          ${this._rowText(setting.title, setting.subtitle)}
          <input
            name=${name}
            type="number"
            min=${setting.min}
            max=${setting.max}
            step=${setting.step ?? 'any'}
            required
            .value=${String(value)}
            @change=${change}
          />
        </label>`;
      case 'choice':
        return html`<label class="row">
          ${this._rowText(setting.title, setting.subtitle)}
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
        return html`<div class="entry-row">
          <input
            id=${name}
            name=${name}
            type="text"
            placeholder=" "
            maxlength=${setting.maxLength ?? 1000}
            spellcheck="false"
            autocomplete="off"
            .value=${String(value ?? '')}
            @change=${change}
          />
          <label for=${name}>${setting.title}</label>
        </div>`;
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
    const { manifest } = entry.plugin;
    const icon = manifest.icon;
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
      ${this._rowText(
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

  private _renderOverview(list: PluginEntry[]) {
    return html`<section
      class="preferences-group"
      aria-labelledby="plugins-installed-title"
    >
      <header class="group-header">
        <h3 class="group-title" id="plugins-installed-title">Installed</h3>
      </header>
      <div class="boxed-list">${list.map(entry => this._renderRow(entry))}</div>
    </section>`;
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
    return html`${this._pageHeader('Back to Plugins', manifest.name, () =>
        this._closeDetail(),
      )}
      <section class="preferences-group" aria-label="About ${manifest.name}">
        ${
          manifest.description
            ? html`<header class="group-header">
                <p class="group-description">${manifest.description}</p>
              </header>`
            : nothing
        }
        <div class="boxed-list">
          <div class="row">
            ${this._rowText(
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
            ${this._rowText('Status', this._status(entry))}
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
                  ${this._rowText('Asks for', manifest.permissions.join(', '))}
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
                  ${this._rowText(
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
            ${this._rowText('On this device', 'Use this plugin here')}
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
                      ${this._rowText(page.title, page.subtitle)}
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
                  ${this._rowText(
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

  /** A sub-page's header: a back button and its title. */
  private _pageHeader(
    back: string,
    title: string,
    close: () => void,
    subtitle?: string,
  ) {
    return html`<header class="page-header">
      <button
        type="button"
        class="btn btn-transparent back"
        aria-label=${back}
        title=${back}
        @click=${close}
      >
        ${chevronLeftIcon}
      </button>
      <h3>${title}</h3>
      ${subtitle ? html`<span class="row-subtitle">${subtitle}</span>` : nothing}
    </header>`;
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
          ${this._rowText(
            'Install a plugin',
            'Upload a plugin zip to the server. It stays off until you turn it on.',
          )}
          <span class="row-suffix">${this._fileButton('Choose file')}</span>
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
        ${canManage ? this._fileButton('Install a plugin…') : nothing}
      </div>
      ${canManage ? this._renderProblems() : nothing}`;
  }

  private _openDetail(plugin: string) {
    this.detail = plugin;
    this.focusNext = '.back';
  }

  private _closeDetail() {
    const plugin = this.detail;
    this.detail = undefined;
    this.focusNext = `[data-plugin="${CSS.escape(plugin ?? '')}"]`;
  }

  private _openPage(plugin: string, page: string) {
    this.pageError = '';
    this.openPage = { plugin, page };
    this.focusNext = '.back';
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

  protected async updated() {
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

  private _renderPage(
    plugins: PluginService,
    page: NonNullable<ReturnType<PluginsPreferences['_currentPage']>>,
  ) {
    const name = plugins.entry(page.plugin)?.plugin.manifest.name ?? '';
    return html`${this._pageHeader(
        `Back to ${name}`,
        page.title,
        () => this._closePage(),
        name,
      )}
      ${
        this.pageError
          ? html`<p class="error-text">${this.pageError}</p>`
          : nothing
      }
      <div class="plugin-settings-page"></div>`;
  }

  render() {
    const plugins = this.plugins.value;
    if (!plugins) return nothing;
    const page = this._currentPage(plugins);
    if (page) return this._renderPage(plugins, page);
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
      ${list.length ? this._renderOverview(list) : nothing}
    `;
  }
}
