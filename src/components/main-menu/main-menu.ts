import { html, LitElement, nothing } from 'lit';
import { customElement, query, state } from 'lit/decorators.js';
import { navigationContext, updateContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import mainMenu from '../../styles/main-menu';
import updateBadge from '../../styles/update-badge';
import { barsIcon } from '../icons/bars';

const ITEMS = [
  { href: '/settings', label: 'Preferences', update: true },
  { href: '/settings/about', label: 'About JSMusicDB', update: false },
] as const;

/**
 * The primary menu of the GNOME HIG: open-menu-symbolic at the end of a
 * header bar, or above the sidebar list, with the app-wide items. It is not
 * for moving between views; the sidebar does that.
 */
@customElement('main-menu')
export class MainMenu extends LitElement {
  @state()
  private updateAvailable = false;
  @state()
  private open = false;
  @query('[popover]')
  private menu?: HTMLElement;
  @query('.menu-button')
  private button?: HTMLButtonElement;

  private readonly navigation = new ServiceConsumer(this, navigationContext);
  protected readonly updates = new ServiceConsumer(
    this,
    updateContext,
    (updates, signal) => {
      this.updateAvailable = updates.available;
      updates.on(
        'available-change',
        ({ available }) => (this.updateAvailable = available),
        { signal },
      );
    },
  );

  static get styles() {
    return [mainMenu, updateBadge];
  }

  private get _label() {
    return this.updateAvailable ? 'Main menu (update available)' : 'Main menu';
  }

  private get _items() {
    return [
      ...(this.shadowRoot?.querySelectorAll<HTMLElement>('[role=menuitem]') ??
        []),
    ];
  }

  /** Opened by pointer, the menu takes focus without marking an item. */
  private byPointer = false;

  private _onToggle = (e: ToggleEvent) => {
    this.open = e.newState === 'open';
    if (!this.open) return;
    this._place();
    if (this.byPointer) this.menu?.focus();
    else this._items[0]?.focus();
    this.byPointer = false;
  };

  /** Below the button, its end lined up with the button's end. */
  private _place() {
    const popover = this.menu;
    const button = this.button;
    if (!popover || !button) return;
    const rect = button.getBoundingClientRect();
    const width = popover.offsetWidth;
    const left = Math.max(
      8,
      Math.min(rect.right - width, innerWidth - width - 8),
    );
    popover.style.top = `${rect.bottom + 6}px`;
    popover.style.left = `${left}px`;
  }

  private _onKeydown = (e: KeyboardEvent) => {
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

  private _go(path: string) {
    this.menu?.hidePopover?.();
    window.history.pushState({ path }, '', path);
    this.navigation.value?.navigate(path);
  }

  render() {
    const badge = (label?: string) =>
      this.updateAvailable
        ? html`<i
            class="update-badge"
            role=${label ? 'img' : nothing}
            aria-label=${label ?? nothing}
            aria-hidden=${label ? nothing : 'true'}
          ></i>`
        : nothing;
    return html`
      <button
        class="menu-button ${this.open ? 'open' : ''}"
        popovertarget="main-menu"
        aria-haspopup="menu"
        @pointerdown=${() => (this.byPointer = true)}
        @keydown=${() => (this.byPointer = false)}
        aria-label=${this._label}
        title=${this._label}
      >
        ${barsIcon}${badge()}
      </button>
      <div
        id="main-menu"
        popover
        role="menu"
        tabindex="-1"
        aria-label="Main menu"
        @toggle=${this._onToggle}
        @keydown=${this._onKeydown}
      >
        ${ITEMS.map(
          item =>
            html`<button
              role="menuitem"
              tabindex="-1"
              @click=${() => this._go(item.href)}
            >
              ${item.label}${item.update ? badge('update available') : nothing}
            </button>`,
        )}
      </div>
    `;
  }
}
