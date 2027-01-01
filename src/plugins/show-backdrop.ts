import { css } from 'lit';
import { playerService } from '../services/player-service';
import { artBackdrop, softVeil } from '../styles/art-backdrop';

const { cssText } = css`
  :host {
    position: absolute;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
  }
  .backdrop,
  .veil {
    display: none;
  }
  ${artBackdrop}
  .veil {
    position: absolute;
    inset: 0;
    background: var(--panel-info-background);
  }
  @container style(--frosted-glass: 1) {
    .backdrop:has(img),
    .backdrop:has(img) + .veil {
      display: block;
    }
  }
  @container style(--soft-backdrop: 1) {
    .veil {
      ${softVeil}
    }
  }
  img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    animation: appear var(--motion) var(--fade-easing);
  }
  @keyframes appear {
    from {
      opacity: 0;
    }
  }
`;

/**
 * Shows the playing art behind an element of a plugin, as on Now playing, also
 * in a window of its own. Only with a skin that has frosted glass. It follows
 * the music until the signal aborts.
 */
export const showBackdrop = (parent: HTMLElement, signal: AbortSignal) => {
  if (signal.aborted) return;
  const page = parent.ownerDocument;
  const host = page.createElement('div');
  host.ariaHidden = 'true';
  const style = page.createElement('style');
  style.textContent = cssText;
  const backdrop = page.createElement('div');
  backdrop.className = 'backdrop';
  const veil = page.createElement('div');
  veil.className = 'veil';
  host.attachShadow({ mode: 'open' }).append(style, backdrop, veil);

  let shown: string | undefined;
  const sync = () => {
    const art = playerService.active ? playerService.art : undefined;
    if (art === shown) return;
    shown = art;
    if (!art) {
      backdrop.replaceChildren();
      return;
    }
    const image = page.createElement('img');
    image.alt = '';
    // the last one stays below until this one is there and covers it
    image.addEventListener('load', () => {
      if (shown === art) backdrop.append(image);
    });
    image.addEventListener('animationend', () => {
      // not put in again: that would start its animation again
      while (image.previousSibling) image.previousSibling.remove();
    });
    image.src = art;
  };
  for (const type of ['art-change', 'active-change'] as const) {
    playerService.on(type, sync, { signal });
  }
  signal.addEventListener('abort', () => host.remove(), { once: true });
  sync();
  parent.append(host);
};
