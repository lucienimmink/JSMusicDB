import { toAddress } from '../../utils/base-path';
import { css, html, LitElement, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import boxedList from '../../styles/boxed-list';
import buttons from '../../styles/buttons';
import container from '../../styles/container';
import headers from '../../styles/headers';
import headerLink from '../../styles/header-link';
import smallMuted from '../../styles/small-muted';
import tag from '../../styles/tag';
import pluginLayout from '../../styles/plugin-layout';
import { pluginContext } from '../../services/contexts';
import type { HomePanelLink } from '../../plugins/api.js';
import type { PluginService } from '../../services/plugin-service';
import { ServiceConsumer } from '../../services/service-consumer';
import { panelRoom } from './panel-room';
import { telemetry } from '../../services/telemetry';

interface Panel {
  key: string;
  title: string;
  link?: HomePanelLink;
  container: HTMLElement;
  controller: AbortController;
  /** Its render function has not finished yet. */
  pending: boolean;
}

/** A place on the home page: a panel, or the room kept for one. */
interface Place {
  key: string;
  panel?: Panel;
}

/** A plugin that is still to load, or is loading. */
const COMING = new Set(['idle', 'loading']);

/**
 * The `homePanels` extension point: each running plugin's panel under a
 * heading, as the home page's own sections are. A panel renders into its
 * container once; its signal aborts when the panel goes, and a panel that
 * throws is left empty rather than breaking the home page. Panels render
 * into this shadow root, so it carries the shared styles plugins may use
 * there, as the plugin dialog does, and each panel is a `.section`.
 *
 * Until a plugin has loaded and drawn its panel, the room it took last time
 * stays free (panel-room.ts).
 */
@customElement('plugin-home-panels')
export class PluginHomePanels extends LitElement {
  @state()
  private places: Place[] = [];
  private panels = new Map<string, Panel>();
  private readonly room = panelRoom;

  static styles = [
    container,
    headers,
    headerLink,
    buttons,
    boxedList,
    smallMuted,
    tag,
    pluginLayout,
    css`
      :host {
        display: block;
      }
      /* a panel with nothing to show takes no room, heading and all */
      section:not(.keeps-room):has(> .plugin-panel:empty) {
        display: none;
      }
    `,
  ];

  /** Remembers the height of the panels as they show. */
  private readonly resize = new ResizeObserver(entries => {
    for (const { target } of entries) this.measure(target as HTMLElement);
  });
  private observed = new Set<Element>();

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
    this.resize.disconnect();
    this.observed.clear();
    for (const panel of this.panels.values()) panel.controller.abort();
    this.panels.clear();
    this.places = [];
  }

  private sync(plugins: PluginService) {
    if (!this.isConnected) return;
    const old = this.panels;
    this.panels = new Map();
    for (const { entry, item } of plugins.homePanels()) {
      const key = `${entry.plugin.manifest.id}/${item.id}`;
      const kept = old.get(key);
      old.delete(key);
      const panel = kept ?? this.draw(key, item.render);
      panel.title = item.title;
      panel.link = item.link;
      this.panels.set(key, panel);
    }
    for (const panel of old.values()) panel.controller.abort();
    this.places = this.arrange(plugins);
  }

  /** Makes a panel and has its plugin render into it. */
  private draw(
    key: string,
    render: (container: HTMLElement, signal: AbortSignal) => unknown,
  ): Panel {
    const panel: Panel = {
      key,
      title: '',
      container: document.createElement('div'),
      controller: new AbortController(),
      pending: true,
    };
    // inset like the home page's own cards, so a panel only draws
    panel.container.className = 'plugin-panel section';
    void (async () => {
      try {
        await render(panel.container, panel.controller.signal);
      } catch (error) {
        console.error(`Home panel ${key} failed:`, error);
        telemetry.plugin(`Home panel ${key} failed`, error);
        panel.container.replaceChildren();
      }
      panel.pending = false;
      this.requestUpdate();
    })();
    return panel;
  }

  /**
   * The panels in the plugins' order, with room between them for those still
   * to come. A plugin that turns out not to show its panel loses its room.
   */
  private arrange(plugins: PluginService): Place[] {
    const keys = new Set([
      ...plugins
        .list()
        .flatMap(({ plugin: { manifest } }) =>
          (manifest.contributes?.homePanels ?? []).map(
            ({ id }) => `${manifest.id}/${id}`,
          ),
        ),
      ...this.room.keys,
    ]);
    const places: Place[] = [];
    for (const key of keys) {
      const panel = this.panels.get(key);
      if (panel) places.push({ key, panel });
      else if (this.room.get(key)) {
        const entry = plugins.entry(key.split('/')[0]);
        const coming = entry
          ? COMING.has(entry.status)
          : // the server's list is not in yet
            plugins.supported === undefined && !plugins.listError;
        if (coming) places.push({ key });
        else this.room.set(key, 0);
      }
    }
    return places;
  }

  private measure(section: HTMLElement) {
    const key = section.dataset.key;
    const panel = key && this.panels.get(key);
    if (!panel || panel.pending || !section.isConnected) return;
    if (!panel.container.hasChildNodes()) this.room.set(key, 0);
    // no height while the page itself is hidden: nothing to learn
    else if (section.offsetHeight) this.room.set(key, section.offsetHeight);
  }

  protected updated() {
    const sections = new Set(
      this.renderRoot.querySelectorAll<HTMLElement>('section'),
    );
    for (const section of this.observed) {
      if (sections.has(section as HTMLElement)) continue;
      this.resize.unobserve(section);
      this.observed.delete(section);
    }
    for (const section of sections) {
      if (!this.observed.has(section)) {
        this.resize.observe(section);
        this.observed.add(section);
      }
      this.measure(section);
    }
  }

  private renderPlace({ key, panel }: Place) {
    const room = !panel || panel.pending ? this.room.get(key) : undefined;
    return html`<section
      class="container container-block ${room ? 'keeps-room' : ''}"
      data-key=${key}
      aria-label=${panel?.title ?? nothing}
      aria-hidden=${panel ? nothing : 'true'}
      style=${room ? `min-height: ${room}px` : nothing}
    >
      ${
        panel
          ? html`<h2 class="header ${panel.link ? 'with-link' : ''}">
                ${panel.title}
                ${
                  panel.link
                    ? html`<a
                        class="header-link"
                        href=${toAddress(panel.link.path)}
                        >${panel.link.title}</a
                      >`
                    : nothing
                }
              </h2>
              ${panel.container}`
          : nothing
      }
    </section>`;
  }

  render() {
    return repeat(
      this.places,
      place => place.key,
      place => this.renderPlace(place),
    );
  }
}
