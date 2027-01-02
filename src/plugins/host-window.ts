import { css } from 'lit';
import '../components/toast/app-toast';
import '../components/tooltip/app-tooltip';
import { settingsService } from '../services/settings-service';
import { telemetry } from '../services/telemetry';
import buttons from '../styles/buttons';
import controls from '../styles/controls';
import forms from '../styles/forms';
import playTime from '../styles/play-time';
import playerGlass from '../styles/player-glass';
import smallMuted from '../styles/small-muted';
import { getSettingByName } from '../utils/settings';
import { showApp } from '../utils/show-app';
import { copySheet, followLook } from '../utils/window-styles';
import type { PluginHost, PluginManifest, PluginWindow } from './api.js';

/**
 * The page of the window: no scrollbars, and all of it for the content.
 * Important, as the styles of the app's own page come after it, and that one
 * always has a scrollbar.
 */
const PAGE = `
  html, body { overflow: hidden !important; height: 100%; }
  #content { height: 100%; }
`;
const styles = [
  buttons,
  controls,
  forms,
  playTime,
  playerGlass,
  smallMuted,
  css`
    .plugin-content {
      height: 100%;
    }
  `,
];

/** Says in the styles whether the user has smaller album art on Now playing. */
const followArtSize = async (page: Document, signal: AbortSignal) => {
  const set = (small: unknown) =>
    page.documentElement.style.setProperty(
      '--now-playing-art',
      small ? 'small' : 'large',
    );
  settingsService.on(
    'change',
    ({ setting, value }) => {
      if (setting === 'smallArt') set(value);
    },
    { signal },
  );
  set(await getSettingByName('smallArt'));
};

/**
 * A plugin's window that floats over other apps (Document Picture-in-Picture).
 * The browser has one at a time for the whole app, and closes it with the app.
 */
export const windowApi = (
  manifest: PluginManifest,
  signal: AbortSignal,
): PluginHost['floatingWindow'] => {
  let current: PluginWindow | undefined;
  return {
    showApp,
    get available() {
      return !!window.documentPictureInPicture;
    },
    async open({ title, width, height, render, styles: own = [], lang }) {
      const pictureInPicture = window.documentPictureInPicture;
      if (!pictureInPicture) {
        throw new Error('This browser has no floating windows');
      }
      current?.close();
      // first of all: the browser only opens it right after a click
      const view = (await pictureInPicture.requestWindow(
        width && height ? { width, height } : {},
      )) as Window & typeof globalThis;
      const controller = new AbortController();
      const close = () => {
        if (controller.signal.aborted) return;
        controller.abort();
        if (current === handle) current = undefined;
        view.close();
      };
      const handle: PluginWindow = { close, signal: controller.signal };
      current = handle;
      view.addEventListener('pagehide', close, { signal: controller.signal });
      signal.addEventListener('abort', close, { signal: controller.signal });
      if (signal.aborted) {
        close();
        return handle;
      }

      const { document: page } = view;
      page.title = String(title);
      const pageStyles = page.createElement('style');
      pageStyles.textContent = PAGE;
      page.head.append(pageStyles);
      // the app's icon, for the window in the taskbar
      for (const {
        rel,
        type,
        href,
        sizes,
        media,
      } of document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')) {
        const icon = page.createElement('link');
        Object.assign(icon, { rel, type, href, sizes: String(sizes), media });
        page.head.append(icon);
      }
      const host = page.createElement('div');
      host.id = 'content';
      const root = host.attachShadow({ mode: 'open' });
      root.adoptedStyleSheets = [
        ...styles.map(style => style.styleSheet!),
        ...own,
      ].map(sheet => copySheet(sheet, view));
      const container = page.createElement('div');
      container.className = 'plugin-content';
      if (lang) container.lang = lang;
      root.append(container);
      // what plugins that are used in it have to say
      page.body.append(
        host,
        document.createElement('app-toast'),
        document.createElement('app-tooltip'),
      );
      followLook(view, controller.signal, () => {});
      void followArtSize(page, controller.signal);
      try {
        await render(container, controller.signal);
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error(`${manifest.name}: the window failed`, error);
          telemetry.plugin('Plugin window failed', error, manifest);
          container.textContent = 'This could not be shown.';
        }
      }
      return handle;
    },
  };
};
