import { LitElement, css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import buttons from '../../styles/buttons';
import { updateContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';

/** AdwBanner at the top of the preferences dialog while an update waits. */
@customElement('update-alert')
export default class UpdateAlert extends LitElement {
  @state()
  private available = false;
  private readonly updates = new ServiceConsumer(
    this,
    updateContext,
    (updates, signal) => {
      this.available = updates.available;
      // The dialog adds the banner each time it opens: look for a new version now.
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
      buttons,
      css`
        :host {
          display: block;
        }
        .banner {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: center;
          gap: 0.375rem 1rem;
          min-height: 3rem;
          box-sizing: border-box;
          padding: 0.375rem 1rem;
          background: color-mix(in srgb, var(--primary) 20%, var(--background));
          text-align: center;
          transition: var(--colour-transition);
        }
        @media (forced-colors: active) {
          .banner {
            border-block: 1px solid CanvasText;
          }
        }
      `,
    ];
  }
  private _update = () => this.updates.value?.applyUpdate();
  render() {
    if (!this.available) return nothing;
    return html`
      <div class="banner" role="status">
        <span>A new version of JSMusicDB is available</span>
        <button
          type="button"
          class="btn btn-primary btn-small"
          @click=${this._update}
        >
          Restart
        </button>
      </div>
    `;
  }
}
