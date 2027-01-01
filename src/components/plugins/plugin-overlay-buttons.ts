import { html, LitElement, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { navigationContext, pluginContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import { renderPluginIcon } from './plugin-icon';
import './plugin-popover';

/**
 * The buttons of the `nowPlayingOverlays` extension point: one per overlay of
 * a running plugin. On Now playing they show and hide it. With `player`, on
 * the player bar, there is no room for an overlay: they open Now playing with
 * it, but a small one (`onTop`) opens in a popover at its button. There they
 * show only with a skin that wants them out of the menu, on wide screens
 * (`--player-plugins`). They render
 * into the page around them, so they look like its own.
 */
@customElement('plugin-overlay-buttons')
export class PluginOverlayButtons extends LitElement {
  @property({ type: Boolean })
  player = false;

  private readonly plugins = new ServiceConsumer(
    this,
    pluginContext,
    (plugins, signal) => {
      plugins.on('change', () => this.requestUpdate(), { signal });
      this.requestUpdate();
    },
  );
  private readonly navigation = new ServiceConsumer(this, navigationContext);

  /** In the page's own tree, for its button styles. */
  protected createRenderRoot() {
    return this;
  }

  private _choose(key: string, open: boolean, onTop: boolean) {
    void this.plugins.value?.setOverlay(
      this.player || !open ? key : undefined,
      onTop,
    );
    if (this.player) this.navigation.value?.navigate('/playing');
  }

  render() {
    const overlays = this.plugins.value?.nowPlayingOverlays() ?? [];
    if (!overlays.length) return nothing;
    return html`${overlays.map(({ entry, item }) => {
      if (this.player && item.onTop) {
        const id = `overlay-${item.key}`;
        return html`<button
            class="btn lg-up"
            data-overlay=${item.key}
            aria-label=${item.title}
            title=${item.title}
            popovertarget=${id}
          >
            ${renderPluginIcon(entry, item.icon)}</button
          ><plugin-popover
            id=${id}
            popover
            role="dialog"
            tabindex="-1"
            aria-label=${item.title}
            .item=${item}
          ></plugin-popover>`;
      }
      const shown = this.plugins.value?.openOverlay(item.onTop);
      const open = shown?.item.key === item.key;
      return html`<button
        class="btn ${this.player ? 'lg-up' : open ? 'active' : ''}"
        data-overlay=${item.key}
        aria-label=${item.title}
        aria-pressed=${this.player ? nothing : String(open)}
        title=${item.title}
        @click=${() => this._choose(item.key, open, item.onTop)}
      >
        ${renderPluginIcon(entry, item.icon)}
      </button>`;
    })}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'plugin-overlay-buttons': PluginOverlayButtons;
  }
}
