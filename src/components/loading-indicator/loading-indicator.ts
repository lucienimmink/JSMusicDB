import { html, LitElement } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { loadingIndicator } from '../../styles/loading-indicator';

/* An AdwSpinner: an arc in the text colour that grows and shrinks as it
   turns, over a faint track. Size it with width; it is 32px by default.
   Use it for waits of unknown length; when the progress is known, show a
   progress bar instead. */
@customElement('loading-indicator')
export class Loading extends LitElement {
  @property()
  label = 'Loading';
  static styles = [loadingIndicator];
  render() {
    return html`
      <svg
        viewBox="0 0 64 64"
        role="progressbar"
        aria-label=${this.label}
        aria-busy="true"
      >
        <circle class="track" cx="32" cy="32" r="28" />
        <circle class="arc" cx="32" cy="32" r="28" pathLength="100" />
        <circle class="spokes" cx="32" cy="32" r="22" pathLength="120" />
      </svg>
    `;
  }
}
