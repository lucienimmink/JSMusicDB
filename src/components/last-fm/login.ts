import { LitElement, html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { CLOSE_LOGIN_PREVIEW } from '../../utils/login-preview';
import boxedList from '../../styles/boxed-list';
import buttons from '../../styles/buttons';
import container from '../../styles/container';
import login from '../../styles/login';
import modals from '../../styles/modals';
import {
  authenticate,
  getSK,
  setLastFMUserName,
  setSk,
} from '../../utils/lastfm';
import { infoIcon } from '../icons/info';
import { timesIcon } from '../icons/times';
import forms from '../../styles/forms';

@customElement('lastfm-login')
export class LetterNav extends LitElement {
  @query('#username')
  private usernameInput!: HTMLInputElement | null;
  @query('#password')
  private passwordInput!: HTMLInputElement | null;
  username: string;
  password: string;
  @state()
  hasSK: boolean;
  @state()
  hasError: boolean;
  @state()
  showInfoModal: boolean;
  /** Dev server only: shown while already signed in, see login-preview. */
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
    this.username = '';
    this.password = '';
    this.hasSK = false;
    this.hasError = false;
    this.preview = false;
    this.hideBanner = false;
    this.showInfoModal = false;
    getSK()
      .then((sk: unknown) => {
        this.hasSK = !!sk;
      })
      .catch(() => {
        this.hasSK = false;
      });
  }
  _onSubmit(e: Event) {
    e.preventDefault();
    this.hasError = false;
    this.username = this.usernameInput?.value || '';
    this.password = this.passwordInput?.value || '';
    authenticate({ username: this.username, password: this.password })
      .then(({ session }: { session: any }) => {
        setSk(session.key).then(() => {
          setLastFMUserName(this.username);
          this.hasSK = true;

          location.reload();
        });
      })
      .catch(() => {
        this.hasError = true;
      });
  }
  _onSkip(e: Event) {
    e.preventDefault();
    // skipping would unlink the real Last.fm account
    if (this.preview) {
      this._closePreview();
      return;
    }
    setSk('dummy').then(() => {
      setLastFMUserName('mdb-skipped');
      this.hasSK = true;
      location.reload();
    });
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
          <p>Optionally you can connect JSMusicDB to your last.fm account</p>
          <p>
            Recently played tracks and playlists based on your last.fm account
            become available, making it a personal experience!
          </p>
          <p>If you aren't interesed you can always just skip this step.</p>
        </div>

        <div class="modal-footer">
          <button class="btn btn-primary" @click=${this._toggleInfo}>
            Got it
          </button>
        </div>
      </div>
    </div>`;
  }
  render() {
    return html`
      ${
        !this.hasSK || this.preview
          ? html`
              <div class="login">
                <div class="login-page">
                  ${
                    this.preview && !this.hideBanner
                      ? html`
                          <div class="preview-banner">
                            Preview: you are still signed in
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
                  <h1>Sign in to Last.fm</h1>
                  <p class="description">
                    Optional: link your Last.fm account for scrobbling, recently
                    played tracks and personal playlists.
                  </p>
                  <button
                    class="btn btn-flat info-button"
                    type="button"
                    @click=${this._toggleInfo}
                  >
                    ${infoIcon} What's this?
                  </button>
                  ${
                    this.hasError
                      ? html`
                          <div class="alert" role="alert">
                            Please check your username and password
                          </div>
                        `
                      : nothing
                  }
                  <form @submit="${(e: Event) => this._onSubmit(e)}">
                    <div class="boxed-list">
                      <div class="entry-row">
                        <input
                          type="text"
                          placeholder=" "
                          required
                          id="username"
                          name="name"
                          autocomplete="username"
                          .value=${this.username}
                        />
                        <label for="username">Username</label>
                      </div>
                      <div class="entry-row">
                        <input
                          type="password"
                          placeholder=" "
                          required
                          id="password"
                          name="password"
                          autocomplete="current-password"
                          .value=${this.password}
                        />
                        <label for="password">Password</label>
                      </div>
                    </div>
                    <div class="actions">
                      <button class="btn btn-primary pill" type="submit">
                        Sign in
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
            `
          : nothing
      }
      ${this._renderModal()}
    `;
  }
}
