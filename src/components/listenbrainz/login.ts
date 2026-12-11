import { LitElement, html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { CLOSE_LOGIN_PREVIEW } from '../../utils/login-preview';
import boxedList from '../../styles/boxed-list';
import buttons from '../../styles/buttons';
import container from '../../styles/container';
import forms from '../../styles/forms';
import login from '../../styles/login';
import modals from '../../styles/modals';
import { getListenBrainzUserName } from '../../utils/listenbrainz';
import {
  linkListenBrainz,
  skipListenBrainz,
} from '../../utils/listenbrainz-session';
import { infoIcon } from '../icons/info';
import { timesIcon } from '../icons/times';

const SETTINGS_URL = 'https://listenbrainz.org/settings/';

type LinkError = 'invalid' | 'unreachable';

@customElement('listenbrainz-login')
export class ListenBrainzLogin extends LitElement {
  @query('#token')
  private tokenInput!: HTMLInputElement | null;
  @state()
  error: LinkError | null;
  @state()
  checking: boolean;
  @state()
  showInfoModal: boolean;
  /** Dev server only: shown while already set up, see login-preview. */
  @property({ type: Boolean })
  preview: boolean;
  /** Dev server only: leaves out the banner of a preview. */
  @property({ type: Boolean, attribute: 'hide-banner' })
  hideBanner: boolean;
  static get styles() {
    return [container, buttons, forms, modals, boxedList, login];
  }
  constructor() {
    super();
    this.error = null;
    this.checking = false;
    this.showInfoModal = false;
    this.preview = false;
    this.hideBanner = false;
  }
  async _onSubmit(e: Event) {
    e.preventDefault();
    const token = this.tokenInput?.value.trim() ?? '';
    if (!token) return;
    this.error = null;
    this.checking = true;
    let userName: string;
    try {
      userName = await getListenBrainzUserName(token);
    } catch (error) {
      // fetch rejects with a TypeError when ListenBrainz cannot be reached
      this.error = error instanceof TypeError ? 'unreachable' : 'invalid';
      this.checking = false;
      return;
    }
    // linking would replace the real token
    if (this.preview) {
      this.checking = false;
      this._closePreview();
      return;
    }
    await linkListenBrainz(token, userName);
    location.reload();
  }
  async _onSkip(e: Event) {
    e.preventDefault();
    if (this.preview) {
      this._closePreview();
      return;
    }
    await skipListenBrainz();
    location.reload();
  }
  _closePreview() {
    this.dispatchEvent(
      new Event(CLOSE_LOGIN_PREVIEW, { bubbles: true, composed: true }),
    );
  }
  _toggleInfo() {
    this.showInfoModal = !this.showInfoModal;
  }
  private _renderModal() {
    return html`<div class="modal-wrapper" ?hidden=${!this.showInfoModal}>
      <div class="modal-backdrop" @click=${this._toggleInfo}></div>
      <div
        class="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="info-title"
      >
        <div class="modal-header">
          <h2 id="info-title">What's this?</h2>
          <button aria-label="Close" @click=${this._toggleInfo}>
            ${timesIcon}
          </button>
        </div>
        <div class="modal-body">
          <p>
            ListenBrainz is a free and open service, run by the MetaBrainz
            Foundation, that keeps track of the music you listen to.
          </p>
          <p>With your user token, JSMusicDB will:</p>
          <ul>
            <li>send every track you play to your ListenBrainz profile</li>
            <li>show the track you are playing now</li>
            <li>add tracks you love as loved recordings</li>
            <li>offer your Weekly Jams as a playlist</li>
            <li>
              show your recently played tracks on the home page when Last.fm is
              not linked
            </li>
          </ul>
          <p>
            The token stays on this device and is only sent to ListenBrainz. You
            can remove it at any time in Settings.
          </p>
          <p>If you aren't interested you can always just skip this step.</p>
        </div>
        <div class="modal-footer">
          <button class="btn btn-primary" @click=${this._toggleInfo}>
            Got it
          </button>
        </div>
      </div>
    </div>`;
  }
  private _renderError() {
    if (!this.error) return nothing;
    return html`<div class="alert" role="alert">
      ${
        this.error === 'unreachable'
          ? 'ListenBrainz could not be reached. Please try again later.'
          : 'ListenBrainz did not accept this token. Please check it and try again.'
      }
    </div>`;
  }
  render() {
    return html`
      <div class="login">
        <div class="login-page">
          ${
            this.preview && !this.hideBanner
              ? html`
                  <div class="preview-banner">
                    Preview: ListenBrainz is already set up
                    <button
                      class="btn btn-flat"
                      type="button"
                      @click=${this._closePreview}
                    >
                      Close
                    </button>
                  </div>
                `
              : nothing
          }
          <div class="app-icon">
            <img src="/assets/android-chrome-192x192.png" alt="" />
          </div>
          <h1>Connect to ListenBrainz</h1>
          <p class="description">
            Optional: add your ListenBrainz user token to keep track of what you
            listen to and get your Weekly Jams.
          </p>
          <button
            class="btn btn-flat info-button"
            type="button"
            @click=${this._toggleInfo}
          >
            ${infoIcon} What's this?
          </button>
          ${this._renderError()}
          <form @submit="${(e: Event) => this._onSubmit(e)}">
            <div class="boxed-list">
              <div class="entry-row">
                <input
                  type="password"
                  placeholder=" "
                  required
                  id="token"
                  name="token"
                  autocomplete="off"
                  spellcheck="false"
                  aria-describedby="token-hint"
                />
                <label for="token">User token</label>
              </div>
            </div>
            <p class="hint" id="token-hint">
              Find your user token on your
              <a href=${SETTINGS_URL} target="_blank" rel="noopener"
                >ListenBrainz settings page</a
              >.
            </p>
            <div class="actions">
              <button
                class="btn btn-primary pill"
                type="submit"
                ?disabled=${this.checking}
              >
                ${this.checking ? 'Checking…' : 'Connect'}
              </button>
              <button
                class="btn btn-flat pill"
                type="button"
                @click="${(e: Event) => this._onSkip(e)}"
              >
                Skip
              </button>
            </div>
          </form>
        </div>
      </div>
      ${this._renderModal()}
    `;
  }
}
