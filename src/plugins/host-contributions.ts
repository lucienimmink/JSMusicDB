import type {
  PageActionPoint,
  PluginService,
} from '../services/plugin-service';
import type {
  PluginAlbum,
  PluginArtist,
  PluginHost,
  PluginManifest,
  PluginPageActions,
  PluginTrack,
} from './api.js';
import { showMenu } from './show-menu.js';
import { showOverlay } from './show-overlay.js';
import { showVisualizer } from './show-visualizer.js';

type Registry = NonNullable<ReturnType<PluginService['registry']>>;

/**
 * What a plugin adds to the app: pages, panels, actions and the like, each
 * only as listed in its manifest. `register` changes the plugin's registry
 * and tells the app.
 */
export const contributionsApi = (
  service: PluginService,
  manifest: PluginManifest,
  signal: AbortSignal,
) => {
  const { id, contributes = {} } = manifest;
  // what a plugin adds, only as listed in its manifest
  const declared = (
    point:
      | 'homePanels'
      | 'nowPlayingActions'
      | 'nowPlayingOverlays'
      | 'nowPlayingVisualizers'
      | 'playlistSources'
      | 'settingsPages'
      | PageActionPoint,
    item: string,
  ) => {
    if (!contributes[point]?.some(contribution => contribution.id === item)) {
      throw new Error(`${item} is not in contributes.${point} of plugin.json`);
    }
  };
  const register = (change: (registry: Registry) => void) => {
    const registry = service.registry(id, signal);
    if (!registry) return;
    change(registry);
    service.contributionsChanged();
  };

  const pageActions = <T>(point: PageActionPoint): PluginPageActions<T> => ({
    define(action, value) {
      declared(point, action);
      register(registry =>
        (registry[point] as Map<string, unknown>).set(action, value),
      );
    },
    setHidden(action, hidden) {
      declared(point, action);
      const key = `${point}:${action}`;
      register(registry =>
        hidden ? registry.hidden.add(key) : registry.hidden.delete(key),
      );
    },
  });

  /** What the manifest names in its permissions, not in `contributes`. */
  const defined = <T extends { title: string }>(
    point: 'artSources' | 'artistPanels' | 'queueProviders',
    permission: string,
    method: string,
  ) => ({
    define(item: string, value: T) {
      if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(item)) {
        throw new Error('An id is lowercase letters, digits and dashes');
      }
      if (!manifest.permissions?.includes(permission)) {
        throw new Error(
          `${permission} is not in the permissions of plugin.json`,
        );
      }
      const call = (value as Record<string, unknown> | undefined)?.[method];
      if (!value?.title || typeof call !== 'function') {
        throw new Error(`${point}.define() takes { title, ${method}() }`);
      }
      register(registry =>
        (registry[point] as Map<string, unknown>).set(item, value),
      );
    },
  });

  const api: Pick<
    PluginHost,
    | 'pages'
    | 'homePanels'
    | 'nowPlayingActions'
    | 'nowPlayingMenu'
    | 'nowPlayingOverlays'
    | 'nowPlayingVisualizers'
    | 'skins'
    | 'playlistSources'
    | 'artistActions'
    | 'albumActions'
    | 'trackActions'
    | 'artSources'
    | 'artistPanels'
    | 'queueProviders'
    | 'settingsPages'
  > = {
    pages: {
      define(path, page) {
        if (
          !contributes.pages?.some(contribution => contribution.path === path)
        ) {
          throw new Error(`${path} is not in contributes.pages of plugin.json`);
        }
        if (!page?.element?.startsWith(`${id}-`)) {
          throw new Error(`A page element's name starts with "${id}-"`);
        }
        register(registry => registry.pages.set(path, page));
      },
    },
    homePanels: {
      define(panel, render, { link } = {}) {
        declared('homePanels', panel);
        if (link && !/^\/(?!\/)/.test(link.path)) {
          throw new Error("A panel's link takes a path in the app");
        }
        register(registry =>
          registry.panels.set(panel, {
            render,
            ...(link && {
              link: { path: link.path, title: String(link.title) },
            }),
          }),
        );
      },
      setHidden(panel, hidden) {
        declared('homePanels', panel);
        const key = `homePanels:${panel}`;
        register(registry =>
          hidden ? registry.hidden.add(key) : registry.hidden.delete(key),
        );
      },
    },
    nowPlayingActions: {
      define(action, value) {
        declared('nowPlayingActions', action);
        register(registry => registry.actions.set(action, value));
      },
      setHidden(action, hidden) {
        declared('nowPlayingActions', action);
        register(registry =>
          hidden ? registry.hidden.add(action) : registry.hidden.delete(action),
        );
      },
    },
    nowPlayingMenu: {
      show: (container, { signal: own, ...options } = {}) =>
        showMenu(
          service,
          id,
          container,
          own ? AbortSignal.any([signal, own]) : signal,
          options,
        ),
    },
    nowPlayingOverlays: {
      define(overlay, render, { onTop } = {}) {
        declared('nowPlayingOverlays', overlay);
        register(registry =>
          registry.overlays.set(overlay, { render, onTop: onTop === true }),
        );
      },
      setHidden(overlay, hidden) {
        declared('nowPlayingOverlays', overlay);
        const key = `nowPlayingOverlays:${overlay}`;
        register(registry =>
          hidden ? registry.hidden.add(key) : registry.hidden.delete(key),
        );
      },
      list: () =>
        service
          .nowPlayingOverlays()
          .filter(({ item }) => !item.onTop)
          .map(({ entry, item }) => {
            const icon = item.icon ?? entry.plugin.manifest.icon;
            return {
              key: item.key,
              title: item.title,
              ...(icon && { icon: new URL(icon, entry.base).href }),
            };
          }),
      on: (type, listener, { signal: own } = {}) =>
        void service.on(type, () => listener(), {
          signal: own ? AbortSignal.any([signal, own]) : signal,
        }),
      show: (key, container, { signal: own } = {}) =>
        showOverlay(
          service,
          key,
          container,
          own ? AbortSignal.any([signal, own]) : signal,
        ),
    },
    nowPlayingVisualizers: {
      define(visualizer, render) {
        declared('nowPlayingVisualizers', visualizer);
        register(registry => registry.visualizers.set(visualizer, render));
      },
      show: (container, { signal: own } = {}) =>
        showVisualizer(
          service,
          container,
          own ? AbortSignal.any([signal, own]) : signal,
        ),
    },
    skins: {
      define(skin, look) {
        if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(skin)) {
          throw new Error(
            "A skin's id is lowercase letters, digits and dashes",
          );
        }
        const title = String(look.title);
        if ('uses' in look) {
          const { uses } = look;
          if (uses && !/^[a-z0-9-]+\/[a-z0-9-]+$/.test(uses.key)) {
            throw new Error('A skin uses another one by {plugin}/{skin}');
          }
          register(registry =>
            registry.skins.set(skin, {
              title,
              uses: uses && { key: uses.key, name: String(uses.name) },
            }),
          );
          return;
        }
        const { stylesheet } = look;
        // a file of the plugin itself: a relative path, and never upwards
        if (!/^([\w-][\w.-]*\/)*[\w-][\w.-]*\.css$/.test(stylesheet)) {
          throw new Error("A skin's stylesheet is a .css file in the plugin");
        }
        const modern = look.modern === true;
        register(registry =>
          registry.skins.set(skin, { title, stylesheet, modern }),
        );
      },
    },
    playlistSources: {
      define(source, render) {
        declared('playlistSources', source);
        register(registry => registry.playlistSources.set(source, render));
      },
      setHidden(source, hidden) {
        declared('playlistSources', source);
        const key = `playlistSources:${source}`;
        register(registry =>
          hidden ? registry.hidden.add(key) : registry.hidden.delete(key),
        );
      },
    },
    artistActions: pageActions<PluginArtist>('artistActions'),
    albumActions: pageActions<PluginAlbum>('albumActions'),
    trackActions: pageActions<PluginTrack>('trackActions'),
    artSources: defined('artSources', 'art:provide', 'find'),
    artistPanels: defined('artistPanels', 'panels:provide', 'render'),
    queueProviders: defined('queueProviders', 'queue:provide', 'next'),
    settingsPages: {
      define(page, value) {
        declared('settingsPages', page);
        if (!value?.element?.startsWith(`${id}-`)) {
          throw new Error(`A page element's name starts with "${id}-"`);
        }
        register(registry => registry.settingsPages.set(page, value));
      },
      setSubtitle(page, subtitle) {
        declared('settingsPages', page);
        register(registry => registry.subtitles.set(page, String(subtitle)));
      },
    },
  };
  return { api, register };
};
