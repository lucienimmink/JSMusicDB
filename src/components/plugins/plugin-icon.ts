import { html } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';
import type { PluginEntry } from '../../services/plugin-service';
import { pluginIcon } from '../icons/plugin';

/**
 * The icon of a plugin's button: its own, else the plugin's, else a puzzle
 * piece. It is drawn in the text colour with a CSS mask (.plugin-icon in the
 * controls styles), as the app's symbolic icons are.
 */
export const renderPluginIcon = (
  entry: PluginEntry,
  icon = entry.plugin.manifest.icon,
) =>
  icon
    ? html`<span
        class="plugin-icon"
        aria-hidden="true"
        style=${styleMap({
          '--plugin-icon': `url("${new URL(icon, entry.base).href.replaceAll('"', '%22')}")`,
        })}
      ></span>`
    : pluginIcon;
