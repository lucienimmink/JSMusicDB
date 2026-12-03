import { LitElement, html, nothing } from 'lit';
import { customElement, query, state } from 'lit/decorators.js';
import buttons from '../../styles/buttons';
import container from '../../styles/container';
import headers from '../../styles/headers';
import login from '../../styles/login';
import modals from '../../styles/modals';
import { animateCSS, animationCSS } from '../../utils/animations';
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
  @query('.modal')
  private modal!: HTMLElement | null;
  @query('.modal-backdrop')
  private modalBackdrop!: HTMLElement | null;
  username: string;
  password: string;
  @state()
  server: string;
  token: string;
  @state()
  hasError: boolean;
  @state()
  showInfoModal: boolean;
  @state()
  versionError: boolean;
  static get styles() {
    return [animationCSS, container, headers, login, buttons, modals, forms];
  }
  constructor() {
    super();
    this.username = '';
    this.password = '';
    this.token = '';
    this.server = '';
    this.hasError = false;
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
      // ok, this is quick and dirty; need better solution
      // eslint-disable-next-line no-self-assign
      location.href = location.href;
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
  async _toggleInfo() {
    if (this.showInfoModal) {
      animateCSS(this.modal, 'fadeOut');
      await animateCSS(this.modalBackdrop, 'fadeOut');
    }
    this.showInfoModal = !this.showInfoModal;
  }
  private _renderModal() {
    return html`<div class="modal-wrapper">
      <div class="modal-backdrop"></div>
      <div class="modal">
        <div class="modal-header">
          <h2 class="header">What's this?</h2>
          <button
            class="btn btn-transparent btn-icon"
            aria-label="toggle information"
            @click=${this._toggleInfo}
          >
            ${timesIcon}
          </button>
        </div>
        <div class="modal-body">
          <p>Welcome to JSMusicDB!</p>
          <p>
            In order to use this music player you need to provide credentials to
            the streamer back-end you would like to use.
          </p>
          <p>
            JSMusicDB is compatible with
            <a
              href="//github.com/lucienimmink/node-mp3stream"
              target="_blank"
              rel="noopener"
              >node-mp3stream</a
            >, a nodejs based music streamer that you can install and run from
            your own pc or NAS.
          </p>
          <p>
            Once installed just provide your username, password and streamer URL
            as configured in node-mp3stream. We do not store your credentials
            anywhere.
          </p>
        </div>

        <div class="modal-footer">
          <button class="btn btn-primary" @click=${this._toggleInfo}>
            Dismiss
          </button>
        </div>
      </div>
    </div>`;
  }
  render() {
    return html`
      ${
        !this.token
          ? html`
              <div class="login">
                <div class="container">
                  <h2 class="header">
                    Login to node-mp3stream
                    <button
                      class="btn btn-transparent btn-icon"
                      aria-label="toggle information"
                      @click=${this._toggleInfo}
                    >
                      ${infoIcon}
                    </button>
                  </h2>
                  ${
                    this.hasError
                      ? html`
                          <div class="alert">
                            Please check your username and password
                          </div>
                        `
                      : nothing
                  }
                  ${
                    this.versionError
                      ? html`
                          <div class="alert">
                            This node-mp3stream version is incompatible or does
                            not support token refresh. Please update the server.
                          </div>
                        `
                      : nothing
                  }
                  <form @submit="${(e: Event) => this._onSubmit(e)}">
                    <div class="row">
                      <label for="username">Username: </label>
                      <input
                        type="text"
                        placeholder="John Doe"
                        required
                        id="username"
                        name="name"
                        .value=${this.username}
                      />
                    </div>
                    <div class="row">
                      <label for="password">Password:</label>
                      <input
                        type="password"
                        placeholder="Password"
                        required
                        id="password"
                        name="password"
                        .value=${this.password}
                      />
                    </div>
                    <div class="row">
                      <label for="server">Server:</label>
                      <input
                        type="text"
                        placeholder="http://localhost"
                        required
                        id="server"
                        name="server"
                        .value=${this.server}
                      />
                    </div>
                    <div class="row buttons">
                      <button class="btn btn-primary" type="submit">
                        Submit
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            `
          : nothing
      }
      ${this.showInfoModal ? this._renderModal() : nothing}
    `;
  }
}
