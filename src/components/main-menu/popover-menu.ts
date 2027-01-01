import { query } from 'lit/decorators.js';
import { WindowElement } from '../../utils/window-element';

/**
 * A header bar menu button with a popover menu (GtkMenuButton with a
 * GtkPopoverMenu). The popover sits in the top layer, anchored below the
 * button in CSS (main-menu styles). The arrow keys, Home and End move between
 * its items. Subclasses render a `.menu-button` with popovertarget and,
 * right after it, a `[popover]` with role=menu, its @toggle bound to
 * _onToggle and its @keydown to _onKeydown.
 */
export abstract class PopoverMenu extends WindowElement {
  @query('[popover]')
  protected menu?: HTMLElement;
  @query('.menu-button')
  protected button?: HTMLButtonElement;

  /** The items that show: the width of the screen can hide some. */
  protected get _items() {
    return [
      ...(this.shadowRoot?.querySelectorAll<HTMLElement>('[role^=menuitem]') ??
        []),
    ].filter(item => item.checkVisibility?.() !== false);
  }

  /** Opened by pointer, the menu takes focus without marking an item. */
  protected byPointer = false;

  protected _onToggle = (e: ToggleEvent) => {
    if (e.newState !== 'open') return;
    if (this.byPointer) this.menu?.focus();
    else this._items[0]?.focus();
    this.byPointer = false;
  };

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
