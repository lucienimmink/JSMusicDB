import { html, LitElement, nothing } from 'lit';
import { customElement } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import { playerContext, pluginContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import { pluginIcon } from '../icons/plugin';
import { ToastEvent } from '../toast/toast-event';
import type { PluginAction } from '../../plugins/api.js';

/**
 * The `nowPlayingActions` extension point: a button per action of a running
 * plugin, next to Now playing's own. It renders into the page around it, so
 * the buttons look like the page's own. A plugin's icon is drawn in the
 * text colour with a CSS mask (.plugin-icon in the Now playing styles), as
 * the app's symbolic icons are.
 */
@customElement('plugin-actions')
export class PluginActions extends LitElement {
  private readonly plugins = new ServiceConsumer(
    this,
    pluginContext,
    (plugins, signal) => {
      plugins.on('change', () => this.requestUpdate(), { signal });
      this.requestUpdate();
    },
  );
  private readonly player = new ServiceConsumer(this, playerContext);

  /** In the page's own tree, for its button styles. */
  protected createRenderRoot() {
    return this;
  }

  private async _run(title: string, run: PluginAction['run']) {
    const { toPluginTrack } = await import('../../plugins/host.js');
    const track = this.player.value?.currentTrack;
    try {
      await run(track ? toPluginTrack(track) : undefined);
    } catch (error) {
      console.error(`${title} failed:`, error);
      this.dispatchEvent(new ToastEvent(`${title} failed`));
    }
  }

  render() {
    const actions = this.plugins.value?.nowPlayingActions() ?? [];
    if (!actions.length) return nothing;
    return html`${actions.map(({ entry, item }) => {
      const icon = item.icon ?? entry.plugin.manifest.icon;
      return html`<button
        class="btn plugin-action"
        aria-label=${item.title}
        title=${item.title}
        @click=${() => this._run(item.title, item.action.run.bind(item.action))}
      >
        ${
          icon
            ? html`<span
                class="plugin-icon"
                aria-hidden="true"
                style=${styleMap({
                  '--plugin-icon': `url("${new URL(icon, entry.base).href.replaceAll('"', '%22')}")`,
                })}
              ></span>`
            : pluginIcon
        }
      </button>`;
    })}`;
  }
}
