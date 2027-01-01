import '../components/plugins/plugin-dialog';
import { telemetry } from '../services/telemetry';
import { pluginWindow } from '../utils/plugin-window';
import type { PluginDialog, PluginHost, PluginManifest } from './api.js';

/** A plugin's dialogs: one at a time, closed when the plugin stops or the
 * app navigates. */
export const dialogApi = (
  manifest: PluginManifest,
  signal: AbortSignal,
): PluginHost['dialog'] => {
  let openDialog: PluginDialog | undefined;
  return {
    open({ title, render, styles = [], lang }) {
      openDialog?.close();
      const controller = new AbortController();
      const element = document.createElement('plugin-dialog');
      element.heading = String(title);
      element.contentLang = lang;
      const close = () => {
        if (controller.signal.aborted) return;
        controller.abort();
        element.close();
        element.remove();
        if (openDialog === handle) openDialog = undefined;
      };
      const handle: PluginDialog = { close, signal: controller.signal };
      openDialog = handle;
      if (signal.aborted) {
        close();
        return handle;
      }
      const own = { signal: controller.signal };
      element.addEventListener('close', close, own);
      signal.addEventListener('abort', close, own);
      globalThis.navigation?.addEventListener('navigatesuccess', close, own);
      const view = pluginWindow(manifest.id);
      if (view !== window) view.addEventListener('pagehide', close, own);
      view.document.body.append(element);
      void (async () => {
        await element.show();
        if (controller.signal.aborted) return;
        element.adoptStyles(styles);
        try {
          await render(element.content, controller.signal);
        } catch (error) {
          if (controller.signal.aborted) return;
          console.error(`${manifest.name}: the dialog failed`, error);
          telemetry.plugin('Plugin dialog failed', error, manifest);
          element.content.textContent = 'This could not be shown.';
        }
      })();
      return handle;
    },
  };
};
