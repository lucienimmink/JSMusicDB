import { get, set } from 'idb-keyval';
import { ToastEvent } from '../components/toast/toast-event';
import { syncThemeColor } from '../utils/colour';
import { dropBootSkin } from '../utils/boot-look';
import { setDocumentStyles } from '../utils/document-styles';
import { getSettingByName } from '../utils/settings';
import { startViewTransition } from '../utils/view-transitions';
import type { PluginEntry, PluginService } from './plugin-service';

/** The stylesheet of the skin that showed last; index.html starts with it. */
const SAVED = 'skin';
/**
 * What is off with a skin unless it says yes itself: it was made for the look
 * without. In front of its stylesheet, which goes over it. index.html starts
 * with the same.
 */
const UNASKED = ':root{--soft-backdrop:0}';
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
  /**
   * What was chosen and the skin that shows for it, or is being loaded. Without
   * a key it is not known yet; an entry is made anew with a new version.
   */
  private current: { choice: string; key?: string; entry?: PluginEntry } = {
    choice: '',
    key: '',
  };

  /** The skin of the last time, before the plugins are known. */
  async restore() {
    try {
      const [key, saved] = await Promise.all([
        getSettingByName('skin'),
        get<SavedSkin>(SAVED),
      ]);
      if (this.current.choice) return;
      if (!key || saved?.key !== key) {
        dropBootSkin();
        return;
      }
      this.current = { choice: key };
      this.show(saved.css, false);
    } catch (error) {
      console.error('Unable to restore the skin:', error);
    }
  }

  /**
   * Shows the chosen skin, or the app's own look when there is none or its
   * plugin is off or gone. It stays the choice, for when the plugin is back.
   * One that uses another skin shows that one, and a toast when it is missing.
   */
  async sync(plugins: PluginService, animate = false) {
    // not known yet, or the server cannot be reached: it stays as it is, as
    // it does while the skin's plugin is loading
    if (plugins.supported === undefined || plugins.listError) return;
    const choice = await getSettingByName('skin');
    if (choice && plugins.toLoad(choice.split('/')[0])) return;
    const skins = plugins.skins();
    const chosen = skins.find(({ item }) => item.key === choice);
    const uses = chosen?.item.uses;
    if (uses && plugins.toLoad(uses.key.split('/')[0])) return;
    const skin = uses
      ? skins.find(({ item }) => item.key === uses.key)
      : chosen;
    // one that uses another skin in turn has no address: that ends here
    const address = skin?.item.address;
    const { current } = this;
    const next = {
      choice,
      key: address ? skin?.item.key : '',
      entry: address ? skin?.entry : undefined,
    };
    if (
      next.choice === current.choice &&
      next.key === current.key &&
      next.entry === current.entry
    )
      return;
    this.current = next;
    if (uses && !address) {
      window.dispatchEvent(
        new ToastEvent(
          `The ${uses.name} skin is missing: JSMusicDB has its own look`,
        ),
      );
    }
    try {
      const css = address ? await this.load(address) : '';
      // another one was chosen while this one loaded
      if (this.current !== next) return;
      this.show(css, animate);
      await set(SAVED, { key: choice, css } satisfies SavedSkin);
    } catch (error) {
      console.error('Unable to load the skin:', error);
      // the next change of the plugins or the choice tries again
      if (this.current === next) this.current = { choice };
    }
  }

  private async load(address: string) {
    const response = await fetch(address);
    if (!response.ok) throw new Error(`${address}: HTTP ${response.status}`);
    return response.text();
  }

  private show(skin: string, animate: boolean) {
    const css = skin && UNASKED + skin;
    if (css === this.css) {
      dropBootSkin();
      return;
    }
    this.css = css;
    const apply = () => {
      setDocumentStyles('skin', css || undefined);
      dropBootSkin();
      syncThemeColor();
    };
    if (animate) startViewTransition(apply, ['theme']);
    else apply();
  }
}

export const skinService = new SkinService();
