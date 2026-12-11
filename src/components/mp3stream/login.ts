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
  canLogin,
  getJwt,
  getPublicKey,
  getServer,
  setAuthenticationTokens,
  setServer,
} from '../../utils/node-mp3stream';
import { infoIcon } from '../icons/info';
import { timesIcon } from '../icons/times';
import forms from '../../styles/forms';

@customElement('mp3stream-login')
export class LetterNav extends LitElement {
  @query('#username')
  private usernameInput!: HTMLInputElement | null;
  @query('#password')
  private passwordInput!: HTMLInputElement | null;
  @query('#server')
  private serverInput!: HTMLInputElement | null;
  username: string;
  password: string;
  @state()
  server: string;
  token: string;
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
  @state()
  versionError: boolean;
  static get styles() {
    return [container, buttons, forms, modals, boxedList, login];
  }
  constructor() {
    super();
    this.username = '';
    this.password = '';
    this.token = '';
    this.server = '';
    this.hasError = false;
    this.preview = false;
    this.hideBanner = false;
    this.showInfoModal = true;
    this.versionError = false;

    getJwt().then(async (jwt: any) => {
      this.token = jwt;
      this.server =
        (await getServer()) || `${location.protocol}//${location.host}`;
    });
  }
  async _onSubmit(e: Event) {
    e.preventDefault();
    this.hasError = false;
    this.username = this.usernameInput?.value || '';
    this.password = this.passwordInput?.value || '';
    this.server = this.serverInput?.value || '';
    if (await canLogin(this.server)) {
      const key = await getPublicKey(this.server);
      const encrypted = await this._encrypt(
        { name: this.username, password: this.password },
        key,
      );
      const authentication = await authenticate(this.server, encrypted);
      if (
        !authentication ||
        typeof authentication !== 'object' ||
        !('jwt' in authentication) ||
        typeof authentication.jwt !== 'string' ||
        authentication.jwt.length === 0
      ) {
        this.hasError = true;
        return;
      }
      if (
        !('refreshToken' in authentication) ||
        typeof authentication.refreshToken !== 'string' ||
        authentication.refreshToken.length === 0
      ) {
        this.versionError = true;
        return;
      }
      this.token = authentication.jwt;
      await setAuthenticationTokens(authentication);
      await setServer(this.server);
      location.reload();
    } else {
      this.versionError = true;
    }
  }
  async _encrypt(user: any, key: any) {
    const encryptionKey = await crypto.subtle.importKey(
      'jwk',
      key,
      {
        name: 'RSA-OAEP',
        hash: 'SHA-512',
      },
      false,
      ['encrypt'],
    );
    const payload = new TextEncoder().encode(JSON.stringify(user));
    return crypto.subtle.encrypt(
      {
        name: 'RSA-OAEP',
      },
      encryptionKey,
      payload,
    );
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
            JSMusicDB plays the music you already own. Your music stays at home,
            on your own computer or NAS, in a small free program called
            node-mp3stream. JSMusicDB plays it from there, wherever you are.
          </p>
          <p>
            To sign in, use the username and password you chose in
            node-mp3stream, and the address where it can be reached. They stay
            with your own server: JSMusicDB never stores them.
          </p>
          <p>
            New to this? Our website explains step by step how to set it up.
          </p>
        </div>

        <div class="modal-footer">
          <a
            class="btn btn-primary"
            href="https://www.arielext.org/"
            target="_blank"
            rel="noopener"
          >
            How to get started
          </a>
          <button class="btn btn-secondary" @click=${this._toggleInfo}>
            Got it
          </button>
        </div>
      </div>
    </div>`;
  }
  render() {
    return html`
      ${
        !this.token || this.preview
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
                  <h1>Sign in to node-mp3stream</h1>
                  <p class="description">
                    Connect to your own music server to play your collection.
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
                  ${
                    this.versionError
                      ? html`
                          <div class="alert" role="alert">
                            This node-mp3stream version is incompatible or does
                            not support token refresh. Please update the server.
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
                      <div class="entry-row">
                        <input
                          type="text"
                          placeholder=" "
                          required
                          id="server"
                          name="server"
                          autocomplete="url"
                          inputmode="url"
                          spellcheck="false"
                          .value=${this.server}
                        />
                        <label for="server">Server</label>
                      </div>
                    </div>
                    <p class="hint">
                      The address of your node-mp3stream server, such as
                      http://localhost
                    </p>
                    <div class="actions">
                      <button class="btn btn-primary pill" type="submit">
                        Sign in
                      </button>
                    </div>
                  </form>
                  <p class="get-started">
                    New to JSMusicDB?
                    <a
                      href="https://www.arielext.org/"
                      target="_blank"
                      rel="noopener"
                      >How to get started</a
                    >
                  </p>
                </div>
              </div>
            `
          : nothing
      }
      ${this._renderModal()}
    `;
  }
}
