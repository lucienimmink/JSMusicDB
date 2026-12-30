import { html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import {
  authenticate,
  canLogin,
  getPublicKey,
  getServer,
  setAuthenticationTokens,
  setServer,
  TooManySignInsError,
} from '../../utils/node-mp3stream';
import {
  LoginError,
  LoginStep,
  credentialRows,
  loginRow,
} from '../login/login-step';

const GET_STARTED_URL = 'https://www.jsmusicdb.com/';

const encrypt = async (
  user: { name: string; password: string },
  key: JsonWebKey,
) => {
  const encryptionKey = await crypto.subtle.importKey(
    'jwk',
    key,
    { name: 'RSA-OAEP', hash: 'SHA-512' },
    false,
    ['encrypt'],
  );
  const payload = new TextEncoder().encode(JSON.stringify(user));
  return crypto.subtle.encrypt({ name: 'RSA-OAEP' }, encryptionKey, payload);
};

const nonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0;

const VERSION_ERROR =
  'This node-mp3stream version is incompatible or does not support token refresh. Please update the server.';

/** Says how long to wait, in whole minutes, when the server told. */
const tooManySignIns = ({ retryAfter }: TooManySignInsError) => {
  if (!retryAfter) return 'Too many failed sign-ins. Try again later.';
  const minutes = Math.ceil(retryAfter / 60);
  return `Too many failed sign-ins. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`;
};

@customElement('mp3stream-login')
export class Mp3streamLogin extends LoginStep {
  @state()
  server = `${location.protocol}//${location.host}`;
  protected readonly account = 'mp3stream';
  protected readonly heading = 'Sign in to node-mp3stream';
  protected readonly description =
    'Connect to your own music server to play your collection.';
  protected readonly submitLabel = 'Sign in';
  constructor() {
    super();
    getServer().then(server => {
      if (server) this.server = server;
    });
  }
  protected async check(form: FormData) {
    const name = String(form.get('name'));
    const password = String(form.get('password'));
    const server = String(form.get('server'));
    if (!(await canLogin(server))) throw new LoginError(VERSION_ERROR);
    const key = await getPublicKey(server);
    const authentication: unknown = await authenticate(
      server,
      await encrypt({ name, password }, key),
    ).catch((error: unknown) => {
      throw error instanceof TooManySignInsError
        ? new LoginError(tooManySignIns(error))
        : error;
    });
    if (
      !authentication ||
      typeof authentication !== 'object' ||
      !('jwt' in authentication) ||
      !nonEmptyString(authentication.jwt)
    ) {
      throw new LoginError('Please check your username and password');
    }
    if (
      !('refreshToken' in authentication) ||
      !nonEmptyString(authentication.refreshToken)
    ) {
      throw new LoginError(VERSION_ERROR);
    }
    const tokens = {
      jwt: authentication.jwt,
      refreshToken: authentication.refreshToken,
    };
    return async () => {
      await setAuthenticationTokens(tokens);
      await setServer(server);
    };
  }
  protected renderFields() {
    return html`<div class="boxed-list">
        ${credentialRows()}
        ${loginRow({
          id: 'server',
          label: 'Server',
          autocomplete: 'url',
          inputmode: 'url',
          describedby: 'server-hint',
          value: this.server,
        })}
      </div>
      <p class="hint" id="server-hint">
        The address of your node-mp3stream server, such as http://localhost
      </p>`;
  }
  protected renderInfo() {
    return html`<p>
        JSMusicDB plays the music you already own. Your music stays at home, on
        your own computer or NAS, in a small free program called node-mp3stream.
        JSMusicDB plays it from there, wherever you are.
      </p>
      <p>
        To sign in, use the username and password you chose in node-mp3stream,
        and the address where it can be reached. They stay with your own server:
        JSMusicDB never stores them.
      </p>
      <p>New to this? Our website explains step by step how to set it up.</p>`;
  }
  protected renderInfoActions() {
    return html`<a
        class="btn btn-primary"
        href=${GET_STARTED_URL}
        target="_blank"
        rel="noopener"
      >
        How to get started
      </a>
      ${this.renderGotIt('btn-secondary')}`;
  }
  protected renderFooter() {
    return html`<p class="get-started">
      New to JSMusicDB?
      <a href=${GET_STARTED_URL} target="_blank" rel="noopener"
        >How to get started</a
      >
    </p>`;
  }
}
