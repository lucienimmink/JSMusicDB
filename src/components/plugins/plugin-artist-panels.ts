import { css, html, LitElement, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import boxedList from '../../styles/boxed-list';
import buttons from '../../styles/buttons';
import headers from '../../styles/headers';
import pluginLayout from '../../styles/plugin-layout';
import smallMuted from '../../styles/small-muted';
import tag from '../../styles/tag';
import type { PluginArtist, PluginArtistPanel } from '../../plugins/api.js';
import { pluginContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import { telemetry } from '../../services/telemetry';

interface Shown {
  key: string;
  panel: PluginArtistPanel;
  /** The page of the artist it was drawn for. */
  path: string;
  container: HTMLElement;
  controller: AbortController;
}

/**
 * `host.artistPanels`: what running plugins show on the page of an artist,
 * under the albums, so nothing there moves when it comes. As with the home
 * panels, each draws into its container once, and one that throws or has
 * nothing to show takes no room.
 */
@customElement('plugin-artist-panels')
export class PluginArtistPanels extends LitElement {
  @property({ attribute: false })
  artist?: PluginArtist;
  @state()
  private panels: Shown[] = [];

  static styles = [
    headers,
    buttons,
    boxedList,
    smallMuted,
    tag,
    pluginLayout,
    css`
      :host {
        display: block;
      }
      section:has(> .plugin-panel:empty) {
        display: none;
      }
    `,
  ];

  private readonly plugins = new ServiceConsumer(
    this,
    pluginContext,
    (plugins, signal) => {
      this.sync();
      plugins.on('change', () => this.sync(), { signal });
    },
  );

  connectedCallback() {
    super.connectedCallback();
    this.sync();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.panels.forEach(({ controller }) => controller.abort());
    this.panels = [];
  }

  protected willUpdate(changed: PropertyValues<this>) {
    if (changed.has('artist')) this.sync();
  }

  private sync() {
    const { artist } = this;
    const plugins = this.isConnected && artist && this.plugins?.value;
    const old = new Set(this.panels);
    this.panels = plugins
      ? plugins.artistPanels().map(({ item: { key, panel } }) => {
          const kept = [...old].find(
            shown => shown.panel === panel && shown.path === artist.path,
          );
          if (kept) old.delete(kept);
          return kept ?? this.draw(key, panel, artist);
        })
      : [];
    old.forEach(({ controller }) => controller.abort());
  }

  private draw(
    key: string,
    panel: PluginArtistPanel,
    artist: PluginArtist,
  ): Shown {
    const container = document.createElement('div');
    container.className = 'plugin-panel section';
    const controller = new AbortController();
    void (async () => {
      try {
        await panel.render(container, controller.signal, artist);
      } catch (error) {
        console.error(`Artist panel ${key} failed:`, error);
        telemetry.plugin(`Artist panel ${key} failed`, error);
        container.replaceChildren();
      }
    })();
    return { key, panel, path: artist.path, container, controller };
  }

  render() {
    return repeat(
      this.panels,
      ({ container }) => container,
      ({ panel, container }) =>
        html`<section aria-label=${panel.title}>
          <h2 class="header">${panel.title}</h2>
          ${container}
        </section>`,
    );
  }
}
