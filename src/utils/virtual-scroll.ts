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

/**
 * Where a row sits in the group under its heading: `first`, `last`, both or
 * neither, as class names. The rows of a group are drawn as one boxed list.
 */
export const groupEdges = <T>(
  items: readonly T[],
  index: number,
  isHeader: (item: T) => boolean,
) => {
  const edge = (at: number) =>
    at < 0 || at >= items.length || isHeader(items[at]);
  return [edge(index - 1) && 'first', edge(index + 1) && 'last']
    .filter(Boolean)
    .join(' ');
};

export interface StickyHeaderState {
  index: number | undefined;
  offset: number;
}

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

  get header(): H | undefined {
    if (this.index === undefined) return undefined;
    const item = this.items()[this.index];
    return item !== undefined && this.isHeader(item) ? item : undefined;
  }

  renderPinned(content: (header: H) => unknown, onClick: (header: H) => void) {
    const header = this.header;
    return html`<li class="pinned-header">
      ${
        header
          ? html`<div
              class="header"
              style=${styleMap({ transform: `translateY(${this.offset}px)` })}
              @click=${() => onClick(header)}
            >
              ${content(header)}
            </div>`
          : nothing
      }
    </li>`;
  }
}
