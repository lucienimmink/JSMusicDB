import { css, html, LitElement } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import boxedList from '../../styles/boxed-list';
import buttons from '../../styles/buttons';
import container from '../../styles/container';
import headers from '../../styles/headers';
import smallMuted from '../../styles/small-muted';
import pluginLayout from '../../styles/plugin-layout';
import { pluginContext } from '../../services/contexts';
import type { PluginService } from '../../services/plugin-service';
import { ServiceConsumer } from '../../services/service-consumer';

interface Panel {
  key: string;
  title: string;
  container: HTMLElement;
  controller: AbortController;
}

/**
 * The `homePanels` extension point: each running plugin's panel under a
 * heading, as the home page's own sections are. A panel renders into its
 * container once; its signal aborts when the panel goes, and a panel that
 * throws is left empty rather than breaking the home page. Panels render
 * into this shadow root, so it carries the shared styles plugins may use
 * there, as the plugin dialog does, and each panel is a `.section`.
 */
@customElement('plugin-home-panels')
export class PluginHomePanels extends LitElement {
  @state()
  private panels: Panel[] = [];

  static styles = [
    container,
    headers,
    buttons,
    boxedList,
    smallMuted,
    pluginLayout,
    css`
      :host {
        display: block;
      }
      /* a panel with nothing to show takes no room, heading and all */
      section:has(> .plugin-panel:empty) {
        display: none;
      }
    `,
  ];

  private readonly plugins = new ServiceConsumer(
    this,
    pluginContext,
    (plugins, signal) => {
      this.sync(plugins);
      plugins.on('change', () => this.sync(plugins), { signal });
    },
  );

  connectedCallback() {
    super.connectedCallback();
    if (this.plugins.value) this.sync(this.plugins.value);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    for (const panel of this.panels) panel.controller.abort();
    this.panels = [];
  }

  private sync(plugins: PluginService) {
    if (!this.isConnected) return;
    const wanted = plugins.homePanels();
    const old = new Map(this.panels.map(panel => [panel.key, panel]));
    const next: Panel[] = [];
    for (const { entry, item } of wanted) {
      const key = `${entry.plugin.manifest.id}/${item.id}`;
      const kept = old.get(key);
      if (kept) {
        old.delete(key);
        next.push(kept);
        continue;
      }
      const panel: Panel = {
        key,
        title: item.title,
        container: document.createElement('div'),
        controller: new AbortController(),
      };
      // inset like the home page's own cards, so a panel only draws
      panel.container.className = 'plugin-panel section';
      next.push(panel);
      void (async () => {
        try {
          await item.render(panel.container, panel.controller.signal);
        } catch (error) {
          console.error(`Home panel ${key} failed:`, error);
          panel.container.replaceChildren();
        }
      })();
    }
    for (const panel of old.values()) panel.controller.abort();
    this.panels = next;
  }

  render() {
    return repeat(
      this.panels,
      panel => panel.key,
      panel =>
        html`<section
          class="container container-block"
          aria-label=${panel.title}
        >
          <h2 class="header">${panel.title}</h2>
          ${panel.container}
        </section>`,
    );
  }
}
