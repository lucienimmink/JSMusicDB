import '@lit-labs/virtualizer';
import { Task } from '@lit/task';
import { LitElement, html, nothing, type TemplateResult } from 'lit';
import container from '../../styles/container';
import headers from '../../styles/headers';
import smallMuted from '../../styles/small-muted';
import virtualScroll from '../../styles/virtual-scroll';
import { libraryContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import {
  StickyHeaderController,
  VirtualizerReveal,
  groupEdges,
} from '../../utils/virtual-scroll';
import '../jump-list/jump-list';
import type { JumpEvent, JumpList } from '../jump-list/jump-list';

/** The heading of a group in the list, such as a letter or a year. */
export interface GroupHeader {
  header: string | number;
  /** How many entries the group has, shown after its heading. */
  count: number;
  /** The jump list's label the group comes under. */
  jumpTo: string | number;
}

export type GroupedItem<T> = T | GroupHeader;

/** What a grouped list shows: its headings and entries, and its jump labels. */
export interface GroupedListContent<T> {
  items: GroupedItem<T>[];
  labels: (string | number)[];
}

export const isGroupHeader = <T extends object>(
  item: GroupedItem<T>,
): item is GroupHeader => 'header' in item && 'jumpTo' in item;

/**
 * A long list of the collection in groups, such as artists by letter or
 * albums by year: virtualized, with the heading of the group in view pinned
 * on top, and a jump list that a heading opens. It reads the collection
 * again after a scan. A view says what the list holds and how an entry
 * looks.
 */
export abstract class GroupedList<T extends object> extends LitElement {
  static styles = [container, headers, smallMuted, virtualScroll];

  /** The accessible name of the jump list. */
  protected jumpListLabel = 'Jump to';
  /** The size of a label in the jump list, for labels longer than a letter. */
  protected jumpSize?: string;

  /** Reads the list's headings and entries from the collection. */
  protected abstract load(): Promise<GroupedListContent<T>>;
  /** One entry of the list, inside its row. */
  protected abstract renderEntry(entry: T): TemplateResult;

  private readonly list = new Task(this, {
    task: () => this.load(),
    args: () => [],
  });
  protected readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on('refresh', () => void this.list.run(), { signal });
    },
  );

  get items(): GroupedItem<T>[] {
    return this.list.value?.items ?? [];
  }
  get labels(): (string | number)[] {
    return this.list.value?.labels ?? [];
  }

  private readonly stickyHeader = new StickyHeaderController(
    this,
    () => this.items,
    isGroupHeader<T>,
  );

  private readonly reveal = new VirtualizerReveal();
  private _jump = ({ label }: JumpEvent) => {
    const scroller = this.shadowRoot?.querySelector('lit-virtualizer');
    const index = this.items.findIndex(
      item => isGroupHeader(item) && String(item.jumpTo) === label,
    );
    if (index > 0) void this.reveal.reveal(scroller, index, { block: 'start' });
    else document.documentElement.scrollTo({ top: 0 });
  };
  private _openJumpList(header: GroupHeader, from?: Element) {
    this.renderRoot
      .querySelector<JumpList>('jump-list')
      ?.open(header.jumpTo, from);
  }

  private _renderHeading(header: GroupHeader) {
    return html`${header.header}
      <span class="small muted">(${header.count})</span>`;
  }
  private _renderItem(item: GroupedItem<T>, index: number) {
    if (isGroupHeader(item))
      return html`<li
        class="header"
        data-index=${index}
        @click=${(event: Event) =>
          this._openJumpList(item, event.currentTarget as Element)}
      >
        ${this._renderHeading(item)}
      </li>`;
    return html`<li
      class="boxed ${groupEdges(this.items, index, isGroupHeader<T>)}"
      data-index=${index}
    >
      ${this.renderEntry(item)}
    </li>`;
  }

  render() {
    const { items } = this;
    return html`<jump-list
        style=${this.jumpSize ? `--jump-size: ${this.jumpSize}` : nothing}
        label=${this.jumpListLabel}
        .labels=${this.labels}
        @jump=${this._jump}
      ></jump-list>
      <div class="container">
        <ol class="virtual-scroll">
          ${
            items.length > 0
              ? html`${this.stickyHeader.renderPinned(
                    header => this._renderHeading(header),
                    (header, from) => this._openJumpList(header, from),
                  )}
                  <lit-virtualizer
                    .scrollTarget=${window}
                    .items=${items}
                    .renderItem=${
                      // a shorter list: it first asks for rows that are gone
                      (item: GroupedItem<T> | undefined, index: number) =>
                        item ? this._renderItem(item, index) : nothing
                    }
                    @visibilityChanged=${this.stickyHeader.update}
                    @rangeChanged=${this.stickyHeader.update}
                  ></lit-virtualizer>`
              : nothing
          }
        </ol>
      </div>`;
  }
}
