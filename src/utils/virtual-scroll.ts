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
  readonly layoutComplete?: Promise<unknown>;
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
 *
 * A row it has not drawn yet it scrolls to by its own sums, which leave out
 * the list's scroll-padding: the row ends up behind a header over the list.
 * So once it has drawn the row, the browser puts it in its place.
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
      row.scrollIntoView(options);
      if (options.behavior !== 'smooth') {
        await this.alignOnceDrawn(list, index, options, pending.signal);
      }
      return;
    }
    list.addEventListener(
      'rangeChanged',
      () => {
        if (list.element(index)) void this.reveal(list, index, options);
      },
      { signal: pending.signal },
    );
  }

  /**
   * Again for as long as drawing rows moves the list, as they can differ in
   * height from what it reckoned with. Only right after the scroll: a later
   * layout comes from the user's own scrolling.
   */
  private async alignOnceDrawn(
    list: RevealableList,
    index: number,
    options: ScrollIntoViewOptions,
    signal: AbortSignal,
  ) {
    const timeUp = new Promise<false>(resolve =>
      setTimeout(resolve, 300, false),
    );
    const drawn = () =>
      Promise.race([
        list.layoutComplete?.then(
          () => true,
          () => true,
        ),
        timeUp,
      ]);
    while ((await drawn()) && !signal.aborted) {
      list.element(index)?.scrollIntoView(options);
    }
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

  renderPinned(
    content: (header: H) => unknown,
    onClick: (header: H, from: Element) => void,
  ) {
    const header = this.header;
    return html`<li class="pinned-header">
      ${
        header
          ? html`<div
              class="header"
              style=${styleMap({ transform: `translateY(${this.offset}px)` })}
              @click=${(event: Event) =>
                onClick(header, event.currentTarget as Element)}
            >
              ${content(header)}
            </div>`
          : nothing
      }
    </li>`;
  }
}
