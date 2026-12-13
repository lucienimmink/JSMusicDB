import { LitElement } from 'lit';
import { query, state } from 'lit/decorators.js';

/**
 * A header bar menu button with a popover menu (GtkMenuButton with a
 * GtkPopoverMenu). The popover sits in the top layer, so it is placed below
 * the button, lined up with the button's end; for a button in the start half
 * of the window, with the button's start. The arrow keys, Home
 * and End move between its items. Subclasses render a `.menu-button` with
 * popovertarget and a `[popover]` with role=menu, its @toggle bound to
 * _onToggle and its @keydown to _onKeydown.
 */
export abstract class PopoverMenu extends LitElement {
  @state()
  protected open = false;
  @query('[popover]')
  protected menu?: HTMLElement;
  @query('.menu-button')
  protected button?: HTMLButtonElement;

  protected get _items() {
    return [
      ...(this.shadowRoot?.querySelectorAll<HTMLElement>('[role^=menuitem]') ??
        []),
    ];
  }

  /** Opened by pointer, the menu takes focus without marking an item. */
  protected byPointer = false;

  protected _onToggle = (e: ToggleEvent) => {
    this.open = e.newState === 'open';
    if (!this.open) return;
    this._place();
    if (this.byPointer) this.menu?.focus();
    else this._items[0]?.focus();
    this.byPointer = false;
  };

  private _place() {
    const popover = this.menu;
    const button = this.button;
    if (!popover || !button) return;
    const rect = button.getBoundingClientRect();
    const width = popover.offsetWidth;
    const atStart = rect.left + rect.width / 2 < innerWidth / 2;
    const left = Math.max(
      8,
      Math.min(
        atStart ? rect.left : rect.right - width,
        innerWidth - width - 8,
      ),
    );
    popover.style.top = `${rect.bottom + 6}px`;
    popover.style.left = `${left}px`;
  }

  protected _onKeydown = (e: KeyboardEvent) => {
    const items = this._items;
    const current = items.indexOf(
      this.shadowRoot?.activeElement as HTMLElement,
    );
    const next = {
      ArrowDown: (current + 1) % items.length,
      ArrowUp: (current - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    items[next]?.focus();
  };

  /** Closes the menu, with the focus back on its button. */
  protected _close() {
    this.menu?.hidePopover?.();
    this.button?.focus();
  }
}
