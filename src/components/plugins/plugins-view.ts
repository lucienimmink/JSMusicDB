import { toAddress } from '../../utils/base-path';
import { css, html, LitElement } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import { pluginContext } from '../../services/contexts';
import type { PluginService } from '../../services/plugin-service';
import { pluginRoute } from '../../services/plugins/routes';
import { ServiceConsumer } from '../../services/service-consumer';
import boxedList from '../../styles/boxed-list';
import container from '../../styles/container';
import headers from '../../styles/headers';
import statusPage from '../../styles/status-page';
import { chevronRightIcon } from '../icons/chevron-right';
import { pluginIcon } from '../icons/plugin';

type Pages = ReturnType<PluginService['pages']>;

/**
 * The Plugins view at /plugins: the pages that running plugins add, one row
 * each, by the page's title with the plugin's name below it. The view
 * switcher only shows it while there is a page; the plugins themselves are
 * set up in Preferences › Plugins.
 */
@customElement('plugins-view')
export class PluginsView extends LitElement {
  @state()
  private pages: Pages = [];

  static styles = [
    container,
    headers,
    boxedList,
    statusPage,
    css`
      :host {
        display: block;
      }
      .container {
        flex-direction: column;
        padding: 1rem;
      }
      a.row {
        color: inherit;
        text-decoration: none;
        &:hover {
          background-color: var(--hover-bg);
        }
        &:active {
          background-color: var(--active-bg);
        }
        .row-suffix svg {
          width: 16px;
          height: 16px;
          opacity: var(--dim-opacity);
        }
      }
      .plugin-icon,
      a.row > svg:first-child {
        flex: none;
        width: 24px;
        height: 24px;
      }
      .plugin-icon {
        background: currentColor;
        mask: var(--plugin-icon) center / contain no-repeat;
      }
    `,
  ];

  private readonly plugins = new ServiceConsumer(
    this,
    pluginContext,
    (plugins, signal) => {
      this.pages = plugins.pages();
      plugins.on('change', () => (this.pages = plugins.pages()), { signal });
    },
  );

  private _icon({ entry, item }: Pages[number]) {
    const icon = item.icon ?? entry.plugin.manifest.icon;
    if (!icon) return pluginIcon;
    const url = new URL(icon, entry.base).href.replaceAll('"', '%22');
    return html`<span
      class="plugin-icon"
      aria-hidden="true"
      style=${styleMap({ '--plugin-icon': `url("${url}")` })}
    ></span>`;
  }

  private _renderEmpty() {
    return html`<div class="status-page">
      <div class="status-icon">${pluginIcon}</div>
      <h3 class="status-title">No plugin pages</h3>
      <p class="status-description">
        Plugins that add a page show it here. Turn plugins on in Preferences ›
        Plugins.
      </p>
    </div>`;
  }

  render() {
    if (!this.plugins.value) return html``;
    return html`<div class="container">
      <h2 class="page-title">Plugins</h2>
      ${
        this.pages.length
          ? html`<nav class="boxed-list" aria-label="Plugin pages">
              ${this.pages.map(
                page =>
                  html`<a
                    class="row"
                    href=${toAddress(pluginRoute(page.entry.plugin.manifest.id, page.item.address))}
                  >
                    ${this._icon(page)}
                    <span class="row-text">
                      <span class="row-title">${page.item.title}</span>
                      <span class="row-subtitle"
                        >${page.entry.plugin.manifest.name}</span
                      >
                    </span>
                    <span class="row-suffix">${chevronRightIcon}</span>
                  </a>`,
              )}
            </nav>`
          : this._renderEmpty()
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'plugins-view': PluginsView;
  }
}
