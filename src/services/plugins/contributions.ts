import type {
  HomePanelLink,
  PanelRenderer,
  PluginAction,
  PluginAlbum,
  PluginArtist,
  PluginArtistPanel,
  PluginArtSource,
  PluginPage,
  PluginPageAction,
  PluginQueueProvider,
  PluginSettingsPage,
  PluginSkin,
  PluginSkinReference,
  PluginTrack,
  PlaylistSourceRenderer,
  VisualizerRenderer,
} from '../../plugins/api.js';
import { matchPage, pageAddress, parsePluginRoute } from './routes';
import { type Contribution, type PluginEntry } from './types';

/** The extension points on the artist and album pages, and in a track's menu. */
export type PageActionPoint = 'artistActions' | 'albumActions' | 'trackActions';

/** A home panel, as the plugin defined it. */
export interface HomePanel {
  render: PanelRenderer;
  link?: HomePanelLink;
}

/** An overlay on Now playing, as the plugin defined it. */
export interface Overlay {
  render: PanelRenderer;
  /** A small one, that opens over another. */
  onTop: boolean;
}

/** What a plugin added while it was active. */
export interface Registry {
  pages: Map<string, PluginPage>;
  panels: Map<string, HomePanel>;
  actions: Map<string, PluginAction>;
  overlays: Map<string, Overlay>;
  visualizers: Map<string, VisualizerRenderer>;
  skins: Map<string, PluginSkin | PluginSkinReference>;
  playlistSources: Map<string, PlaylistSourceRenderer>;
  artistActions: Map<string, PluginPageAction<PluginArtist>>;
  albumActions: Map<string, PluginPageAction<PluginAlbum>>;
  trackActions: Map<string, PluginPageAction<PluginTrack>>;
  artSources: Map<string, PluginArtSource>;
  artistPanels: Map<string, PluginArtistPanel>;
  queueProviders: Map<string, PluginQueueProvider>;
  settingsPages: Map<string, PluginSettingsPage>;
  /** The text under a settings page's row. */
  subtitles: Map<string, string>;
  /**
   * Hidden contributions: an id for Now playing actions, `{point}:{id}` for
   * home panels, Now playing overlays, playlist sources and the actions on
   * the artist and album pages, and `settings:{key}` for settings rows.
   */
  hidden: Set<string>;
}

export const emptyRegistry = (): Registry => ({
  pages: new Map(),
  panels: new Map(),
  actions: new Map(),
  overlays: new Map(),
  visualizers: new Map(),
  skins: new Map(),
  playlistSources: new Map(),
  artistActions: new Map(),
  albumActions: new Map(),
  trackActions: new Map(),
  artSources: new Map(),
  artistPanels: new Map(),
  queueProviders: new Map(),
  settingsPages: new Map(),
  subtitles: new Map(),
  hidden: new Set(),
});

/** A skin to choose: with a stylesheet of its own, or that of another one. */
export type SkinItem = { key: string; title: string } & (
  | { address: string; modern?: boolean; uses?: undefined }
  | {
      address?: undefined;
      modern?: undefined;
      uses: PluginSkinReference['uses'];
    }
);

type PageAction<P extends PageActionPoint> =
  Registry[P] extends Map<string, infer A> ? A : never;

/** What the contributions are read from: the plugin service's state. */
export interface ContributionSource {
  /** Every plugin, in the server's order. */
  list(): PluginEntry[];
  entry(id: string): PluginEntry | undefined;
  /** Whether a plugin may run here. */
  mayRun(entry: PluginEntry): boolean;
  /** What a running plugin added, while it runs. */
  registryOf(id: string): Registry | undefined;
}

/**
 * What plugins add to the app, for it to show: the contributions their
 * manifests list, each with what the running plugin registered for it, and
 * without those the plugin hid.
 */
export class PluginContributions {
  constructor(private readonly source: ContributionSource) {}

  /**
   * The pages in the manifests of plugins that may run, with the address to
   * link to. A page that needs a param, such as `/track/:id`, has none and
   * is left out.
   */
  pages(): Contribution<{
    path: string;
    title: string;
    icon?: string;
    address: string;
  }>[] {
    return this.source
      .list()
      .filter(entry => this.source.mayRun(entry))
      .flatMap(entry =>
        (entry.plugin.manifest.contributes?.pages ?? []).flatMap(item => {
          const address = pageAddress(item.path);
          return address ? [{ entry, item: { ...item, address } }] : [];
        }),
      );
  }

  /** The title of a plugin page's route, for the header bar. */
  pageTitle(route: string): string | undefined {
    const match = parsePluginRoute(route);
    if (!match) return undefined;
    return matchPage(
      this.source.entry(match.id)?.plugin.manifest.contributes?.pages,
      match.path,
    )?.page.title;
  }

  /** The home panels of running plugins. */
  homePanels(): Contribution<{
    id: string;
    title: string;
    render: PanelRenderer;
    link?: HomePanelLink;
  }>[] {
    return this.shown(
      'homePanels',
      registry => registry.panels,
      'homePanels:',
    ).map(({ entry, item, value }) => ({ entry, item: { ...item, ...value } }));
  }

  /** The Now playing buttons of running plugins. */
  nowPlayingActions(): Contribution<{
    id: string;
    title: string;
    icon?: string;
    action: PluginAction;
  }>[] {
    return this.shown('nowPlayingActions', registry => registry.actions).map(
      ({ entry, item, value }) => ({ entry, item: { ...item, action: value } }),
    );
  }

  /** The overlays on Now playing of running plugins, with a key for each. */
  nowPlayingOverlays(): Contribution<{
    key: string;
    id: string;
    title: string;
    icon?: string;
    render: PanelRenderer;
    onTop: boolean;
  }>[] {
    return this.shown(
      'nowPlayingOverlays',
      registry => registry.overlays,
      'nowPlayingOverlays:',
    ).map(({ entry, item, value }) => ({
      entry,
      item: {
        ...item,
        ...value,
        key: `${entry.plugin.manifest.id}/${item.id}`,
      },
    }));
  }

  /**
   * The visualizers for Now playing, with a key for each. Those of a plugin
   * that is still loading are there too, without `render`, so that the chosen
   * one is known from the start.
   */
  nowPlayingVisualizers(): Contribution<{
    key: string;
    id: string;
    title: string;
    render?: VisualizerRenderer;
  }>[] {
    return this.source
      .list()
      .filter(entry => this.source.mayRun(entry) && entry.status !== 'failed')
      .flatMap(entry => {
        const { id, contributes } = entry.plugin.manifest;
        const active = entry.status === 'active';
        return (contributes?.nowPlayingVisualizers ?? []).flatMap(item => {
          const render = active
            ? this.source.registryOf(id)?.visualizers.get(item.id)
            : undefined;
          if (active && !render) return [];
          return [
            { entry, item: { ...item, key: `${id}/${item.id}`, render } },
          ];
        });
      });
  }

  /**
   * The skins of running plugins, each with a key, and the address of its
   * stylesheet or the skin it uses.
   */
  skins(): Contribution<SkinItem>[] {
    return this.source
      .list()
      .filter(entry => entry.status === 'active')
      .flatMap(entry => {
        const { id } = entry.plugin.manifest;
        const skins = this.source.registryOf(id)?.skins ?? [];
        return [...skins].map(([skin, look]) => ({
          entry,
          item: {
            key: `${id}/${skin}`,
            title: look.title,
            ...('uses' in look
              ? { uses: look.uses }
              : {
                  address: new URL(look.stylesheet, entry.base).href,
                  modern: look.modern,
                }),
          },
        }));
      });
  }

  /**
   * The playlist sources of running plugins, each with the id of its entry
   * on the playlists page: `{plugin}.{source}`, which the app's own
   * playlists, without a dot, never are.
   */
  playlistSources(): Contribution<{
    key: string;
    id: string;
    title: string;
    render: PlaylistSourceRenderer;
  }>[] {
    return this.shown(
      'playlistSources',
      registry => registry.playlistSources,
      'playlistSources:',
    ).map(({ entry, item, value }) => ({
      entry,
      item: {
        ...item,
        key: `${entry.plugin.manifest.id}.${item.id}`,
        render: value,
      },
    }));
  }

  /** The buttons of running plugins on the artist or album page. */
  pageActions<P extends PageActionPoint>(
    point: P,
  ): Contribution<{
    id: string;
    title: string;
    icon?: string;
    action: PageAction<P>;
  }>[] {
    return this.shown(
      point,
      registry => registry[point] as Map<string, PageAction<P>>,
      `${point}:`,
    ).map(({ entry, item, value }) => ({
      entry,
      item: { ...item, action: value },
    }));
  }

  /** The places running plugins find art, in the server's order. */
  artSources() {
    return this.defined(registry => registry.artSources).map(
      ({ entry, key, value }) => ({
        entry,
        item: { key, title: value.title, source: value },
      }),
    );
  }

  /** The panels of running plugins on the page of an artist. */
  artistPanels() {
    return this.defined(registry => registry.artistPanels).map(
      ({ entry, key, value }) => ({
        entry,
        item: { key, title: value.title, panel: value },
      }),
    );
  }

  /** What running plugins can have follow a playlist. */
  queueProviders() {
    return this.defined(registry => registry.queueProviders).map(
      ({ entry, key, value }) => ({
        entry,
        item: { key, title: value.title, provider: value },
      }),
    );
  }

  /** What active plugins registered that is not in a manifest, with a key. */
  private defined<T>(registered: (registry: Registry) => Map<string, T>) {
    return this.source
      .list()
      .filter(entry => entry.status === 'active')
      .flatMap(entry => {
        const { id } = entry.plugin.manifest;
        const registry = this.source.registryOf(id);
        return registry
          ? [...registered(registry)].map(([item, value]) => ({
              entry,
              key: `${id}/${item}`,
              value,
            }))
          : [];
      });
  }

  /** Whether a running plugin hid one of its settings rows. */
  settingHidden(id: string, key: string) {
    return !!this.source.registryOf(id)?.hidden.has(`settings:${key}`);
  }

  /** A running plugin's pages in Preferences, as its manifest lists them. */
  settingsPages(id: string): {
    id: string;
    title: string;
    subtitle?: string;
    page: PluginSettingsPage;
  }[] {
    const entry = this.source.entry(id);
    const registry = this.source.registryOf(id);
    if (!entry || entry.status !== 'active' || !registry) return [];
    return (entry.plugin.manifest.contributes?.settingsPages ?? []).flatMap(
      ({ id: page, title }) => {
        const defined = registry.settingsPages.get(page);
        if (!defined) return [];
        const subtitle = registry.subtitles.get(page);
        return [{ id: page, title, subtitle, page: defined }];
      },
    );
  }

  /**
   * The items of active plugins' manifests at an extension point that the
   * plugin registered, without those it hid (by `{hiddenPrefix}{id}`).
   */
  private shown<T>(
    point:
      | 'homePanels'
      | 'nowPlayingActions'
      | 'nowPlayingOverlays'
      | 'playlistSources'
      | PageActionPoint,
    registered: (registry: Registry) => Map<string, T>,
    hiddenPrefix = '',
  ) {
    return this.source
      .list()
      .filter(entry => entry.status === 'active')
      .flatMap(entry => {
        const registry = this.source.registryOf(entry.plugin.manifest.id);
        if (!registry) return [];
        return (entry.plugin.manifest.contributes?.[point] ?? []).flatMap(
          item => {
            const value = registered(registry).get(item.id);
            const hidden = registry.hidden.has(`${hiddenPrefix}${item.id}`);
            return value && !hidden ? [{ entry, item, value }] : [];
          },
        );
      });
  }
}
