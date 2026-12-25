import { get, set } from 'idb-keyval';
import { syncThemeColor } from '../utils/colour';
import { setDocumentStyles } from '../utils/document-styles';
import { getSettingByName } from '../utils/settings';
import { startViewTransition } from '../utils/view-transitions';
import type { PluginEntry, PluginService } from './plugin-service';

/** The stylesheet of the skin that showed last, to start with. */
const SAVED = 'skin';
interface SavedSkin {
  key: string;
  css: string;
}

/**
 * The look of the app from a plugin: a stylesheet that gives the custom
 * properties of base.css other values. They reach every component, as custom
 * properties are inherited into shadow roots.
 *
 * Plugins load once the app is usable. The skin is kept on this device, so
 * the app starts with it rather than changing its look a moment later.
 */
export class SkinService {
  private css = '';
  /** What shows, or is being loaded: an entry is made anew with a new version. */
  private current: { key: string; entry?: PluginEntry } = { key: '' };

  /** The skin of the last time, before the plugins are known. */
  async restore() {
    try {
      const [key, saved] = await Promise.all([
        getSettingByName('skin'),
        get<SavedSkin>(SAVED),
      ]);
      if (!key || saved?.key !== key || this.current.key) return;
      this.current = { key };
      this.show(saved.css, false);
    } catch (error) {
      console.error('Unable to restore the skin:', error);
    }
  }

  /**
   * Shows the chosen skin, or the app's own look when there is none or its
   * plugin is off or gone. It stays the choice, for when the plugin is back.
   */
  async sync(plugins: PluginService, animate = false) {
    // not known yet, or the server cannot be reached: it stays as it is, as
    // it does while the skin's plugin is loading
    if (plugins.supported === undefined || plugins.listError) return;
    const choice = await getSettingByName('skin');
    if (choice && plugins.toLoad(choice.split('/')[0])) return;
    const skin = plugins.skins().find(({ item }) => item.key === choice);
    const next = { key: skin?.item.key ?? '', entry: skin?.entry };
    if (next.key === this.current.key && next.entry === this.current.entry)
      return;
    this.current = next;
    try {
      const css = skin ? await this.load(skin.item.address) : '';
      // another one was chosen while this one loaded
      if (this.current !== next) return;
      this.show(css, animate);
      await set(SAVED, { key: next.key, css } satisfies SavedSkin);
    } catch (error) {
      console.error('Unable to load the skin:', error);
      // the next change of the plugins or the choice tries again
      if (this.current === next) this.current = { key: next.key };
    }
  }

  private async load(address: string) {
    const response = await fetch(address);
    if (!response.ok) throw new Error(`${address}: HTTP ${response.status}`);
    return response.text();
  }

  private show(css: string, animate: boolean) {
    if (css === this.css) return;
    this.css = css;
    const apply = () => {
      setDocumentStyles('skin', css || undefined);
      syncThemeColor();
    };
    if (animate) startViewTransition(apply, ['theme']);
    else apply();
  }
}

export const skinService = new SkinService();
