import { html, nothing } from 'lit';
import type {
  LitElement,
  ReactiveController,
  ReactiveControllerHost,
} from 'lit';
import { styleMap } from 'lit/directives/style-map.js';

export const handleScroll = (
  scroller: Pick<RevealableList, 'element'> | null | undefined,
  index = 0,
) => {
  const offsetted = index === 0 ? 0 : index - 1;
  scroller?.element(offsetted)?.scrollIntoView({ block: 'start' });
  if (offsetted === 0) {
    document.documentElement.scrollTo({ top: 0 });
  }
};

/** What revealing a row needs of a lit-virtualizer. */
interface RevealableList extends HTMLElement {
  readonly updateComplete: Promise<unknown>;
  element(
    index: number,
  ): { scrollIntoView(options?: ScrollIntoViewOptions): void } | undefined;
}

/**
 * Scrolls a row of a lit-virtualizer into view, once the virtualizer knows
 * it. The virtualizer takes new items in its own update, after its host's:
 * until then it knows the rows from before, such as those a filter left.
 * And it takes them only once its layout has loaded, some updates later: on
 * opening the page, or when the list was just made, it does not know the
 * row yet. Then the row is revealed as soon as the virtualizer lays out its
 * rows (rangeChanged). A new reveal cancels one still waiting.
 */
export class VirtualizerReveal {
  private pending?: AbortController;

  async reveal(
    list: RevealableList | null | undefined,
    index: number,
    options: ScrollIntoViewOptions,
  ) {
    this.cancel();
    if (!list) return;
    const pending = new AbortController();
    this.pending = pending;
    await list.updateComplete;
    if (pending.signal.aborted) return;
    const row = list.element(index);
    if (row) {
      pending.abort();
      row.scrollIntoView(options);
      return;
    }
    list.addEventListener(
      'rangeChanged',
      () => {
        const row = list.element(index);
        if (!row) return;
        pending.abort();
        row.scrollIntoView(options);
      },
      { signal: pending.signal },
    );
  }

  cancel() {
    this.pending?.abort();
    this.pending = undefined;
  }
}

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
