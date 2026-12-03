import { html, nothing } from 'lit';
import type {
  LitElement,
  ReactiveController,
  ReactiveControllerHost,
} from 'lit';
import { styleMap } from 'lit/directives/style-map.js';

export const handleScroll = (scroller: any, index = 0) => {
  const offsetted = index === 0 ? 0 : index - 1;
  scroller?.element(offsetted).scrollIntoView({ block: 'start' });
  if (offsetted === 0) {
    document.querySelector('html')?.scrollTo({ top: 0 });
  }
};

export interface StickyHeaderState {
  /** Index (in the virtualizer's items) of the header that owns the top row. */
  index: number | undefined;
  /** Negative offset (px) so the next header can push the pinned one away. */
  offset: number;
}

/**
 * Works out which section header belongs in the pinned slot above a
 * lit-virtualizer list. The virtualizer positions its rows absolutely, so
 * `position: sticky` on the rows themselves can't work; instead the list
 * renders one pinned header and asks this function what it should show.
 *
 * Every rendered row must carry `data-index` (its index in `items`) and header
 * rows must have the `header` class.
 */
export const findStickyHeader = <T>(
  virtualizer: Element | null | undefined,
  pinned: HTMLElement | null | undefined,
  items: readonly T[],
  isHeader: (item: T) => boolean,
): StickyHeaderState => {
  if (!virtualizer || !pinned) return { index: undefined, offset: 0 };

  const pinnedTop = pinned.getBoundingClientRect().top;
  const pinnedHeight =
    pinned.querySelector<HTMLElement>('.header')?.offsetHeight ?? 0;
  // A row "reaches" the pinned slot once its top is at (or above) the slot.
  const threshold = pinnedTop + 1;

  let current: { index: number; top: number } | undefined;
  let nextTop = Infinity;
  let firstRendered = Infinity;

  for (const row of virtualizer.querySelectorAll<HTMLElement>(
    ':scope > [data-index]',
  )) {
    const index = Number(row.dataset.index);
    firstRendered = Math.min(firstRendered, index);
    if (!row.classList.contains('header')) continue;
    const { top } = row.getBoundingClientRect();
    if (top <= threshold) {
      if (!current || top > current.top) current = { index, top };
    } else {
      nextTop = Math.min(nextTop, top);
    }
  }

  let index = current?.index;
  if (index === undefined && Number.isFinite(firstRendered)) {
    // The owning header is above everything rendered: walk back in the data.
    for (let i = firstRendered; i >= 0; i--) {
      if (isHeader(items[i])) {
        index = i;
        break;
      }
    }
  }

  const overlap = nextTop - (pinnedTop + pinnedHeight);
  return { index, offset: overlap < 0 ? overlap : 0 };
};

/**
 * Keeps a pinned section header in sync with a window-scrolled
 * lit-virtualizer in the host's render root. The host renders the slot with
 * `renderPinned()` as the first child of the list, right before the
 * `<lit-virtualizer>`, and calls `update` from the virtualizer's
 * `visibilityChanged` and `rangeChanged` events.
 */
export class StickyHeaderController<
  T,
  H extends T,
> implements ReactiveController {
  private index: number | undefined;
  private offset = 0;
  private frame = 0;

  constructor(
    private readonly host: ReactiveControllerHost & LitElement,
    private readonly items: () => readonly T[],
    private readonly isHeader: (item: T) => item is H,
  ) {
    host.addController(this);
  }

  hostConnected() {
    window.addEventListener('scroll', this.update, { passive: true });
  }

  hostDisconnected() {
    window.removeEventListener('scroll', this.update);
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** Recomputes the pinned header on the next frame. */
  update = () => {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      const root = this.host.renderRoot;
      const { index, offset } = findStickyHeader(
        root.querySelector('lit-virtualizer'),
        root.querySelector<HTMLElement>('.pinned-header'),
        this.items(),
        this.isHeader,
      );
      if (index === this.index && offset === this.offset) return;
      this.index = index;
      this.offset = offset;
      this.host.requestUpdate();
    });
  };

  /** The header item currently in the pinned slot. */
  get header(): H | undefined {
    if (this.index === undefined) return undefined;
    const item = this.items()[this.index];
    return item !== undefined && this.isHeader(item) ? item : undefined;
  }

  /** Renders the pinned slot; `content` renders the inside of a header row. */
  renderPinned(content: (header: H) => unknown, onClick: () => void) {
    const header = this.header;
    return html`<li class="pinned-header">
      ${
        header
          ? html`<div
              class="header"
              style=${styleMap({ transform: `translateY(${this.offset}px)` })}
              @click=${onClick}
            >
              ${content(header)}
            </div>`
          : nothing
      }
    </li>`;
  }
}
