import { html, LitElement, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import buttons from '../../styles/buttons';
import container from '../../styles/container';
import statusPage from '../../styles/status-page';
import { navigationContext, pluginContext } from '../../services/contexts';
import type { PluginService } from '../../services/plugin-service';
import { matchPage, parsePluginRoute } from '../../services/plugins/routes';
import { ServiceConsumer } from '../../services/service-consumer';
import { pluginIcon } from '../icons/plugin';
import '../loading-indicator/loading-indicator';
import { telemetry } from '../../services/telemetry';

/** A valid custom element name, as the plugin's page element must be. */
const ELEMENT_NAME = /^[a-z][a-z0-9-]*-[a-z0-9-]*$/;

type View =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'page'; element: HTMLElement };

/** Gives a page whose path is a pattern the values from the address. */
const setParams = (
  element: HTMLElement,
  params: Record<string, string> | undefined,
) => {
  if (params) Object.assign(element, { params });
};

/**
 * A plugin's page, at /plugins/{id}/…: loads the plugin when it has not
 * been, then its page's module, and shows its element. When any of that
 * fails it says so, with a way to Preferences › Plugins, instead of an empty
 * page.
 */
@customElement('plugin-page')
export class PluginPage extends LitElement {
  @property()
  route = '';
  @state()
  private view: View = { kind: 'loading' };
  /**
   * The element per plugin and page, so going back keeps its state, and
   * another param of the same page, such as a period, keeps its element.
   */
  private readonly elements = new Map<string, HTMLElement>();
  private request = 0;
  /** Opened before the server's list of plugins came in. */
  private waitingForList = false;

  static styles = [container, buttons, statusPage];

  private readonly navigation = new ServiceConsumer(this, navigationContext);
  private readonly plugins = new ServiceConsumer(
    this,
    pluginContext,
    (plugins, signal) => {
      void this.show(plugins);
      // turned off, updated or failed while the page shows
      plugins.on(
        'change',
        () => {
          const match = parsePluginRoute(this.route);
          const entry = match && plugins.entry(match.id);
          if (this.waitingForList) {
            void this.show(plugins);
          } else if (this.view.kind === 'page' && entry?.status !== 'active') {
            for (const key of this.elements.keys()) {
              if (key.startsWith(`${match?.id}/`)) this.elements.delete(key);
            }
            void this.show(plugins);
          } else if (this.view.kind === 'error' && entry?.status === 'active') {
            void this.show(plugins);
          }
        },
        { signal },
      );
    },
  );

  protected willUpdate(changed: Map<string, unknown>) {
    if (changed.has('route') && this.plugins.value) {
      void this.show(this.plugins.value);
    }
  }

  private async show(plugins: PluginService) {
    const request = ++this.request;
    this.waitingForList = false;
    const match = parsePluginRoute(this.route);
    if (!match) {
      this.view = { kind: 'error', message: 'There is no such page.' };
      return;
    }
    const found = matchPage(
      plugins.entry(match.id)?.plugin.manifest.contributes?.pages,
      match.path,
    );
    const known = found && this.elements.get(`${match.id}${found.page.path}`);
    if (known && plugins.entry(match.id)?.status === 'active') {
      setParams(known, found.params);
      this.view = { kind: 'page', element: known };
      return;
    }
    // the list comes in after the app starts
    if (
      !plugins.entry(match.id) &&
      plugins.supported === undefined &&
      !plugins.listError
    ) {
      this.view = { kind: 'loading' };
      this.waitingForList = true;
      return;
    }
    this.view = { kind: 'loading' };
    try {
      const result = await plugins.page(match.id, match.path);
      if (request !== this.request) return;
      if ('error' in result) {
        this.view = { kind: 'error', message: result.error! };
        return;
      }
      const { element, load } = result.page;
      await load?.();
      if (request !== this.request) return;
      if (!ELEMENT_NAME.test(element) || !customElements.get(element)) {
        throw new Error(`<${element}> is not defined`);
      }
      const node = document.createElement(element);
      setParams(node, result.params);
      this.elements.set(`${match.id}${result.path}`, node);
      this.view = { kind: 'page', element: node };
    } catch (error) {
      if (request !== this.request) return;
      console.error(`Plugin page ${this.route} failed to load:`, error);
      telemetry.plugin('Plugin page failed to load', error, { id: match.id });
      this.view = {
        kind: 'error',
        message: 'This page of the plugin failed to load.',
      };
    }
  }

  private _openPreferences() {
    this.navigation.value?.openDialog('preferences', 'plugins');
  }

  render() {
    switch (this.view.kind) {
      case 'page':
        return this.view.element;
      case 'loading':
        return html`<div class="container status-page">
          <div class="status-icon">
            <loading-indicator label="Loading the page"></loading-indicator>
          </div>
        </div>`;
      case 'error':
        return html`<div class="container status-page">
          <div class="status-icon">${pluginIcon}</div>
          <h3 class="status-title">The page cannot be shown</h3>
          <p class="status-description">${this.view.message}</p>
          ${
            this.navigation.value
              ? html`<button
                  class="btn btn-secondary"
                  @click=${this._openPreferences}
                >
                  Plugin preferences
                </button>`
              : nothing
          }
        </div>`;
    }
  }
}
