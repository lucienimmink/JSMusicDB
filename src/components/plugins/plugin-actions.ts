import { html, LitElement, nothing } from 'lit';
import { customElement } from 'lit/decorators.js';
import { playerContext, pluginContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import { renderPluginIcon } from './plugin-icon';
import { runPluginAction } from './run-action';

/**
 * The `nowPlayingActions` extension point: a button per action of a running
 * plugin, next to Now playing's own, and on the player bar with a skin that
 * wants them there (`--player-plugins`). It renders into the page around it,
 * so the buttons look like the page's own.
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

  render() {
    const actions = this.plugins.value?.nowPlayingActions() ?? [];
    if (!actions.length) return nothing;
    return html`${actions.map(({ entry, item }) => {
      return html`<button
        class="btn plugin-action"
        aria-label=${item.title}
        title=${item.title}
        @click=${() => runPluginAction(item.title, item.action, this.player.value)}
      >
        ${renderPluginIcon(entry, item.icon)}
      </button>`;
    })}`;
  }
}
