import { LitElement, css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import alert from '../../styles/alert';
import buttons from '../../styles/buttons';
import { updateContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';

@customElement('update-alert')
export default class UpdateAlert extends LitElement {
  @state()
  private available = false;
  private readonly updates = new ServiceConsumer(
    this,
    updateContext,
    (updates, signal) => {
      this.available = updates.available;
      // Runs each time the settings page opens: look for a new version now.
      void updates.checkForUpdate();
      updates.on(
        'available-change',
        ({ available }) => (this.available = available),
        { signal },
      );
    },
  );
  static get styles() {
    return [
      alert,
      buttons,
      css`
        .alert-update {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: center;
          gap: 0.5rem 1rem;
        }
      `,
    ];
  }
  private _update = () => this.updates.value?.applyUpdate();
  render() {
    if (!this.available) return nothing;
    return html`
      <div class="alert alert-info" role="status">
        <span>A new version of JSMusicDB is available.</span>
        <button
          type="button"
          class="btn btn-primary btn-small"
          @click=${this._update}
        >
          Update now
        </button>
      </div>
    `;
  }
}
