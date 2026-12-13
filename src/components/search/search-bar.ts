import { css, html, LitElement } from 'lit';
import { customElement, property, query } from 'lit/decorators.js';
import { navigationContext } from '../../services/contexts';
import type { MenuAction } from '../../services/navigation-service';
import { ServiceConsumer } from '../../services/service-consumer';
import forms from '../../styles/forms';
import { showsColumnBrowser } from '../../utils/views';
import { searchIcon } from '../icons/search';
import { timesIcon } from '../icons/times';

/** How long typing has to pause before the results follow. */
export const SEARCH_DELAY = 250;

const SEARCH_ROUTE = /^\/search\/([^/?#]*)/;

const queryOf = (route: string) => {
  const raw = SEARCH_ROUTE.exec(route)?.[1];
  if (raw === undefined) return undefined;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
};

/** Whether a key press is meant for something else than the page. */
const isForSomethingElse = (event: KeyboardEvent) =>
  event
    .composedPath()
    .some(
      target =>
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.matches(
            'input, textarea, select, dialog, [role=listbox], [role=menu], [role=slider]',
          )),
    );

/**
 * A search mode for the header bar: a bar with a search entry that slides
 * down over it. The header bar's search button, Ctrl+F or typing anywhere
 * outside a field opens it. Results follow as you type: the first query adds
 * a history entry, later ones replace it, so Back leaves the search in one
 * step. Escape or the close button closes it and goes back to where the
 * search started; Enter moves the focus to the first result. In the column
 * browser typing does not open it: its columns have their own filters. Once the focus
 * leaves the bar, it hides and the results stay; the header bar then shows
 * the search as a page of its own.
 */
@customElement('search-bar')
export class SearchBar extends LitElement {
  @property({ type: Boolean, reflect: true })
  open = false;
  /** The app's current route, to follow searches opened by URL or Back. */
  @property()
  route = '';
  @query('input')
  private input?: HTMLInputElement;
  /** This search added a history entry, to go back over when it closes. */
  private pushed = false;
  /** The page the search started on, while the bar is open. */
  private origin: string | null = null;
  private timer?: ReturnType<typeof setTimeout>;
  /** What had the focus before the bar took it. */
  private returnFocus: HTMLElement | null = null;

  private readonly navigation = new ServiceConsumer(
    this,
    navigationContext,
    (navigation, signal) => {
      navigation.on('search-request', ({ action }) => this._request(action), {
        signal,
      });
    },
  );

  static styles = [
    forms,
    css`
      :host {
        display: block;
      }
      /* over the header bar, it drags an installed app's window as the
         header bar does; the entry and the button do not */
      .bar {
        app-region: drag;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        box-sizing: border-box;
        height: 50px;
        padding: 0 7px;
        background: var(--headerbar-bg);
        color: var(--text-color);
        box-shadow: var(--search-bar-shadow, var(--headerbar-raised-shadow));
        transition: var(--colour-transition);
      }
      .entry,
      button {
        app-region: no-drag;
      }
      .entry {
        position: relative;
        flex: 0 1 30rem;
        min-width: 0;
        svg {
          position: absolute;
          inset-inline-start: 10px;
          top: 50%;
          width: 16px;
          translate: 0 -50%;
          opacity: 0.6;
          pointer-events: none;
        }
      }
      .entry input[type='search'] {
        box-sizing: border-box;
        width: 100%;
        margin: 0;
        padding-inline-start: 34px;
        &::-webkit-search-cancel-button {
          display: none;
        }
      }
      button {
        display: flex;
        flex: none;
        align-items: center;
        justify-content: center;
        width: 36px;
        height: 36px;
        padding: 0;
        border: 0;
        border-radius: var(--radius-small);
        background: none;
        color: inherit;
        cursor: pointer;
        &:hover {
          background: var(--hover-bg);
        }
        &:active {
          background: var(--active-bg);
        }
        &:focus-visible {
          outline: 2px solid var(--focus-ring);
          outline-offset: 2px;
        }
        svg {
          width: 16px;
        }
      }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    window.addEventListener('keydown', this._onWindowKeydown);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener('keydown', this._onWindowKeydown);
    clearTimeout(this.timer);
  }

  protected willUpdate(changed: Map<PropertyKey, unknown>) {
    if (!changed.has('route')) return;
    const query = queryOf(this.route);
    if (query === undefined) {
      // back where the search started (the back button, or Back): done
      if (this.open && this.route === this.origin) {
        this.open = false;
        this.origin = null;
        this.navigation.value?.setSearchOpen(false);
      }
      // left the results, for an artist or an album: Escape only closes
      this.pushed = false;
      return;
    }
    // a search opened by its URL or by Back shows in the bar
    if (!this.open) this._show(query);
  }

  private _request(action: MenuAction) {
    const open = action === 'toggle' ? !this.open : action === 'open';
    if (open) this.show();
    else this.close();
  }

  /** Opens the bar and puts the focus in its entry, with `text` typed. */
  async show(text?: string) {
    if (!this.open) {
      this.returnFocus = this._activeElement();
      this.origin = this.route;
      this._show(text === undefined ? (queryOf(this.route) ?? '') : '');
    }
    // keys typed while the bar opens are added up, not lost
    if (text !== undefined && this.input) {
      this.input.value += text;
      this._schedule();
    }
    await this.updateComplete;
    const input = this.input;
    if (!input) return;
    input.focus();
    if (text === undefined) {
      input.select();
    } else {
      input.setSelectionRange(input.value.length, input.value.length);
    }
  }

  private _show(query: string) {
    this.open = true;
    if (this.input) this.input.value = query;
    else
      void this.updateComplete.then(
        () => this.input && (this.input.value = query),
      );
    this.navigation.value?.setSearchOpen(true);
  }

  /** Closes the bar, and leaves the results it brought up. */
  close() {
    if (!this.open) return;
    clearTimeout(this.timer);
    this.open = false;
    this.origin = null;
    this.navigation.value?.setSearchOpen(false);
    if (this.pushed && queryOf(location.pathname) !== undefined) {
      history.back();
    }
    this.pushed = false;
    const target = this.returnFocus;
    this.returnFocus = null;
    if (target?.isConnected) target.focus();
  }

  private _activeElement() {
    let active = document.activeElement;
    while (active?.shadowRoot?.activeElement) {
      active = active.shadowRoot.activeElement;
    }
    return active instanceof HTMLElement ? active : null;
  }

  private _onWindowKeydown = (event: KeyboardEvent) => {
    if (event.defaultPrevented) return;
    const ctrl = event.ctrlKey || event.metaKey;
    if (ctrl && !event.altKey && event.key.toLowerCase() === 'f') {
      event.preventDefault();
      void this.show();
      return;
    }
    // type to search: a printable key, not meant for a field or a list.
    // Not in the column browser: its columns have filters of their own.
    if (
      showsColumnBrowser(this.route) ||
      ctrl ||
      event.altKey ||
      event.key.length !== 1 ||
      event.key === ' ' ||
      isForSomethingElse(event)
    ) {
      return;
    }
    event.preventDefault();
    void this.show(event.key);
  };

  /** The focus left the bar: hide it, and keep the results. */
  private _onFocusOut = (event: FocusEvent) => {
    if (!this.open) return;
    const next = event.relatedTarget;
    if (next instanceof Node && this.shadowRoot?.contains(next)) return;
    // once the focus has settled: switching to another window keeps the bar,
    // and so does a press on its own close button
    setTimeout(() => {
      if (!this.open || !document.hasFocus()) return;
      if (this.shadowRoot?.activeElement) return;
      if (this.shadowRoot?.querySelector('.bar:active')) return;
      this.hide();
    });
  };

  /** Hides the bar, leaving the page as it is: the results stay. */
  hide() {
    if (!this.open) return;
    // what was typed but not searched for yet is searched for now
    if (this.timer !== undefined) this._search();
    this.open = false;
    this.origin = null;
    this.returnFocus = null;
    this.navigation.value?.setSearchOpen(false);
  }

  private _onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      this._search();
      this.navigation.value?.focusSearchResults();
    }
  }

  private _schedule() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this._search(), SEARCH_DELAY);
  }

  private _search() {
    clearTimeout(this.timer);
    this.timer = undefined;
    const query = this.input?.value.trim() ?? '';
    if (!query || query === queryOf(location.pathname)) return;
    const path = `/search/${encodeURIComponent(query)}`;
    if (this.pushed && queryOf(location.pathname) !== undefined) {
      history.replaceState({ path }, '', path);
    } else {
      history.pushState({ path }, '', path);
      this.pushed = true;
    }
    this.navigation.value?.navigate(path);
  }

  render() {
    return html`<div
      class="bar"
      role="search"
      ?inert=${!this.open}
      @focusout=${this._onFocusOut}
    >
      <div class="entry">
        ${searchIcon}
        <input
          type="search"
          placeholder="Search the library…"
          aria-label="Search the library"
          enterkeyhint="search"
          autocomplete="off"
          @input=${this._schedule}
          @keydown=${this._onKeydown}
        />
      </div>
      <button
        type="button"
        @click=${() => this.close()}
        aria-label="Close search"
        title="Close search"
      >
        ${timesIcon}
      </button>
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'search-bar': SearchBar;
  }
}
