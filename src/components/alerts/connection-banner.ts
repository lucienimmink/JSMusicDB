import { LitElement, css, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import buttons from '../../styles/buttons';
import { libraryContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';

/** How long the connection may be gone before the banner says so: the
 * stream tries again every 3 seconds, and mostly comes back at once. */
export const LOST_AFTER_MS = 5000;

/**
 * AdwBanner under the top bars while the app cannot reach the server: what
 * the server sends (scans, remote playback, plugin changes) waits until it
 * is back. The stream tries again on its own; Retry, or the device coming
 * back online, tries at once.
 */
@customElement('connection-banner')
export default class ConnectionBanner extends LitElement {
  /** Shown; the app makes room for it under the top bars. */
  @property({ type: Boolean, reflect: true })
  lost = false;
  /** Whether the device has a network, as the browser knows. */
  @state()
  private online = navigator.onLine;
  /** Retry was pressed, and the stream has not answered yet. */
  @state()
  private retrying = false;
  private lostTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly library = new ServiceConsumer(
    this,
    libraryContext,
    (library, signal) => {
      library.on(
        'sse-change',
        ({ connected }) => this._connectionChanged(connected),
        { signal },
      );
    },
  );
  static styles = [
    buttons,
    css`
      :host {
        display: block;
      }
      :host(:not([lost])) {
        display: none;
      }
      .banner {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 1rem;
        height: 3rem;
        box-sizing: border-box;
        padding: 0 1rem;
        background: color-mix(in srgb, var(--primary) 20%, var(--background));
        text-align: center;
        transition: var(--colour-transition);
      }
      span {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }
      button {
        flex-shrink: 0;
      }
      @media (forced-colors: active) {
        .banner {
          border-block: 1px solid CanvasText;
        }
      }
    `,
  ];
  connectedCallback() {
    super.connectedCallback();
    window.addEventListener('online', this._networkChanged);
    window.addEventListener('offline', this._networkChanged);
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener('online', this._networkChanged);
    window.removeEventListener('offline', this._networkChanged);
    clearTimeout(this.lostTimer);
    this.lostTimer = undefined;
  }
  private _connectionChanged(connected: boolean) {
    if (connected) {
      clearTimeout(this.lostTimer);
      this.lostTimer = undefined;
      this.lost = false;
      return;
    }
    this.retrying = false;
    if (this.lost || this.lostTimer) return;
    this.lostTimer = setTimeout(() => {
      this.lostTimer = undefined;
      this.lost = !this.library.value?.sseConnected;
    }, LOST_AFTER_MS);
  }
  private _networkChanged = () => {
    this.online = navigator.onLine;
    // back on the network: no need to wait for the next try
    if (this.online) this.library.value?.retryConnection();
  };
  private _retry = () => {
    this.retrying = true;
    this.library.value?.retryConnection();
  };
  /** Also while not shown: it slides away with what it said. */
  render() {
    return html`
      <div class="banner" role="status">
        <span
          >${this.online ? "Can't reach your server" : "You're offline"}</span
        >
        <button
          type="button"
          class="btn btn-primary btn-small"
          ?disabled=${this.retrying}
          @click=${this._retry}
        >
          ${this.retrying ? 'Connecting…' : 'Retry'}
        </button>
      </div>
    `;
  }
}
