import { html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { authenticate, setLastFMUserName, setSk } from '../../utils/lastfm';
import { LoginError, LoginStep, entryRow } from '../login/login-step';

@customElement('lastfm-login')
export class LastFmLogin extends LoginStep {
  protected readonly account = 'lastfm';
  protected readonly heading = 'Sign in to Last.fm';
  protected readonly description =
    'Optional: link your Last.fm account for scrobbling, recently played tracks and personal playlists.';
  protected readonly submitLabel = 'Sign in';
  protected async check(form: FormData) {
    const username = String(form.get('name'));
    const password = String(form.get('password'));
    const key: unknown = (await authenticate({ username, password }))?.session
      ?.key;
    if (typeof key !== 'string' || !key) {
      throw new LoginError('Please check your username and password');
    }
    return async () => {
      await setSk(key);
      await setLastFMUserName(username);
    };
  }
  protected async skip() {
    await setSk('dummy');
    await setLastFMUserName('mdb-skipped');
  }
  protected renderFields() {
    return html`<div class="boxed-list">
      ${entryRow({
        id: 'username',
        name: 'name',
        label: 'Username',
        autocomplete: 'username',
      })}
      ${entryRow({
        id: 'password',
        label: 'Password',
        type: 'password',
        autocomplete: 'current-password',
      })}
    </div>`;
  }
  protected renderInfo() {
    return html`<p>
        Optionally you can connect JSMusicDB to your last.fm account
      </p>
      <p>
        Recently played tracks and playlists based on your last.fm account
        become available, making it a personal experience!
      </p>
      <p>If you aren't interested you can always just skip this step.</p>`;
  }
}
