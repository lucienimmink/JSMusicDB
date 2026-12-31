import { css, html, LitElement, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import boxedList from '../../styles/boxed-list';
import buttons from '../../styles/buttons';
import forms from '../../styles/forms';
import smallMuted from '../../styles/small-muted';
import pluginLayout from '../../styles/plugin-layout';
import type {
  PluginPlaylist,
  PlaylistSourceRenderer,
} from '../../plugins/api.js';
import { telemetry } from '../../services/telemetry';
import type { Playlist } from '../../utils/player';
import { getPlaylistSize } from '../../utils/settings';
import musicdb from '../musicdb';

/** A playlist source, as the plugin service lists it. */
export interface PlaylistSourceItem {
  key: string;
  title: string;
  render: PlaylistSourceRenderer;
}

/** The tracks of the collection with these ids, in their order. */
export const tracksByIds = async (ids: readonly unknown[]) =>
  (await musicdb).findTracksByIds(ids);

/**
 * A source of the `playlistSources` extension point on the playlists page.
 * Its plugin renders into it each time the user chooses it; its signal
 * aborts when the user chooses another playlist or the plugin stops. What
 * the source shows goes to `onShow`, which the page shows as a playlist:
 * null for none.
 */
@customElement('plugin-playlist-source')
export class PluginPlaylistSource extends LitElement {
  @property({ attribute: false })
  source: PlaylistSourceItem | undefined;
  @property({ attribute: false })
  onShow: (playlist: Playlist | null) => void = () => {};
  @state()
  private failed = false;
  private container: HTMLElement | undefined;
  private controller: AbortController | undefined;

  static styles = [
    buttons,
    forms,
    boxedList,
    smallMuted,
    pluginLayout,
    css`
      :host {
        display: block;
      }
      /* what the plugin draws: blocks with room between them */
      .plugin-playlist-source {
        display: grid;
        gap: 0.75rem;
      }
    `,
  ];

  protected willUpdate(changed: PropertyValues<this>) {
    const before = changed.get('source');
    // the same render function: still the same run of the same plugin
    if (
      changed.has('source') &&
      (before?.key !== this.source?.key ||
        before?.render !== this.source?.render)
    ) {
      this.draw();
    }
  }

  connectedCallback() {
    super.connectedCallback();
    // back on the page: drawn anew, as when chosen again
    if (this.source && !this.controller) this.draw();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.controller?.abort();
    this.controller = undefined;
  }

  private draw() {
    this.controller?.abort();
    this.controller = undefined;
    this.container = undefined;
    this.failed = false;
    const source = this.source;
    if (!source || !this.isConnected) return;
    const container = document.createElement('div');
    container.className = 'plugin-playlist-source';
    const controller = new AbortController();
    const { signal } = controller;
    this.container = container;
    this.controller = controller;
    const show = async ({
      name,
      tracks,
      plays,
      continueWith,
    }: PluginPlaylist) => {
      if (!Array.isArray(tracks)) throw new Error('show() takes track ids');
      const found = await tracksByIds(tracks);
      if (!signal.aborted) {
        this.onShow(
          found.length
            ? {
                name: String(name || source.title),
                tracks: found,
                type: 'playlist',
                ...(plays && { playcounts: { ...plays } }),
                ...(continueWith && {
                  provider: `${source.key.split('.')[0]}/${continueWith}`,
                }),
              }
            : null,
        );
      }
      return found.length;
    };
    void (async () => {
      try {
        const max = await getPlaylistSize();
        if (signal.aborted) return;
        await source.render(container, { signal, max, show });
      } catch (error) {
        if (signal.aborted) return;
        console.error(`Playlist source ${source.key} failed:`, error);
        telemetry.plugin(`Playlist source ${source.key} failed`, error);
        this.failed = true;
      }
    })();
  }

  render() {
    if (this.failed) {
      return html`<p class="small muted" role="status">
        ${this.source?.title} could not be shown.
      </p>`;
    }
    return this.container ?? nothing;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'plugin-playlist-source': PluginPlaylistSource;
  }
}
