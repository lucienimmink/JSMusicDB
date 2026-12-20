import { html, LitElement, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { navigationContext, pluginContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import { renderPluginIcon } from './plugin-icon';

/**
 * The buttons of the `nowPlayingOverlays` extension point: one per overlay of
 * a running plugin. On Now playing they show and hide it. With `player`, on
 * the player bar, there is no room for an overlay: they open Now playing with
 * it. They render into the page around them, so they look like its own.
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

  private _choose(key: string, open: boolean) {
    void this.plugins.value?.setOverlay(this.player || !open ? key : undefined);
    if (this.player) this.navigation.value?.navigate('/playing');
  }

  render() {
    const overlays = this.plugins.value?.nowPlayingOverlays() ?? [];
    if (!overlays.length) return nothing;
    const shown = this.plugins.value?.openOverlay()?.item.key;
    return html`${overlays.map(({ entry, item }) => {
      const open = item.key === shown;
      return html`<button
        class="btn ${this.player ? 'lg-up' : open ? 'active' : ''}"
        data-overlay=${item.key}
        aria-label=${item.title}
        aria-pressed=${this.player ? nothing : String(open)}
        title=${item.title}
        @click=${() => this._choose(item.key, open)}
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
