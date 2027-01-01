import { css } from 'lit';
import type { PluginService } from '../services/plugin-service';
import { telemetry } from '../services/telemetry';
import boxedList from '../styles/boxed-list';
import buttons from '../styles/buttons';
import { floatingGlass } from '../styles/player-glass';
import smallMuted from '../styles/small-muted';
import type { PanelRenderer } from './api.js';

/**
 * As the panel on Now playing: see plugin-overlay. With a skin that has frosted
 * glass it floats too, as far from the edges as there.
 */
const styles = [
  buttons,
  boxedList,
  smallMuted,
  css`
    :host {
      display: block;
      height: 100%;
    }
    .plugin-overlay {
      height: 100%;
      overflow-y: auto;
      scrollbar-width: var(--scrollbar-width);
      overscroll-behavior: contain;
    }
    @container style(--frosted-glass: 1) {
      :host {
        box-sizing: border-box;
        padding: 0.5rem;
      }
      .plugin-overlay:not(:empty, :has(> [data-message])) {
        ${floatingGlass}
      }
    }
    /* only a message: in the middle */
    .plugin-overlay:has(> [data-message]) {
      display: grid;
      place-content: center;
      padding-inline: 1rem;
      box-sizing: border-box;
      text-align: center;
    }
    /* an answer is mostly there before this would show */
    [data-message='loading'] {
      animation: appear var(--motion) 0.6s both;
    }
    @keyframes appear {
      from {
        opacity: 0;
      }
    }
  `,
]
  .map(({ cssText }) => cssText)
  .join('\n');

/**
 * Shows an overlay of Now playing, by its key, in an element of a plugin, also
 * in a window of its own. It is empty while the overlay is not there, such as
 * with its plugin turned off, until the signal aborts.
 */
export const showOverlay = (
  service: PluginService,
  key: string,
  parent: HTMLElement,
  signal: AbortSignal,
) => {
  if (signal.aborted) return;
  const page = parent.ownerDocument;
  let running:
    | { render: PanelRenderer; host: HTMLElement; controller: AbortController }
    | undefined;
  const clear = () => {
    running?.controller.abort();
    running?.host.remove();
    running = undefined;
  };
  const sync = () => {
    const render = service
      .nowPlayingOverlays()
      .find(({ item }) => item.key === key)?.item.render;
    // the same render function: still the same run of the same plugin
    if (render === running?.render) return;
    clear();
    if (!render) return;
    const host = page.createElement('div');
    const style = page.createElement('style');
    style.textContent = styles;
    const container = page.createElement('div');
    container.className = 'plugin-overlay';
    host.attachShadow({ mode: 'open' }).append(style, container);
    parent.append(host);
    const controller = new AbortController();
    running = { render, host, controller };
    void (async () => {
      try {
        await render(container, controller.signal);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error(`Overlay ${key} failed:`, error);
        telemetry.plugin(`Overlay ${key} failed`, error);
        const message = page.createElement('p');
        message.dataset.message = '';
        message.role = 'status';
        message.textContent = 'This could not be shown.';
        container.replaceChildren(message);
      }
    })();
  };
  service.on('change', sync, { signal });
  signal.addEventListener('abort', clear, { once: true });
  sync();
};
