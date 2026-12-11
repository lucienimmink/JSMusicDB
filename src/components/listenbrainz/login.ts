import { html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { getListenBrainzUserName } from '../../utils/listenbrainz';
import {
  linkListenBrainz,
  skipListenBrainz,
} from '../../utils/listenbrainz-session';
import { LoginError, LoginStep, entryRow } from '../login/login-step';

const SETTINGS_URL = 'https://listenbrainz.org/settings/';

@customElement('listenbrainz-login')
export class ListenBrainzLogin extends LoginStep {
  protected readonly account = 'listenbrainz';
  protected readonly heading = 'Connect to ListenBrainz';
  protected readonly description =
    'Optional: add your ListenBrainz user token to keep track of what you listen to and get your Weekly Jams.';
  protected readonly submitLabel = 'Connect';
  protected readonly previewText = 'Preview: ListenBrainz is already set up';
  protected async check(form: FormData) {
    const token = String(form.get('token')).trim();
    let userName: string;
    try {
      userName = await getListenBrainzUserName(token);
    } catch (error) {
      // fetch rejects with a TypeError when ListenBrainz cannot be reached
      throw new LoginError(
        error instanceof TypeError
          ? 'ListenBrainz could not be reached. Please try again later.'
          : 'ListenBrainz did not accept this token. Please check it and try again.',
      );
    }
    return () => linkListenBrainz(token, userName);
  }
  protected skip() {
    return skipListenBrainz();
  }
  protected renderFields() {
    return html`<div class="boxed-list">
        ${entryRow({
          id: 'token',
          label: 'User token',
          type: 'password',
          autocomplete: 'off',
          describedby: 'token-hint',
        })}
      </div>
      <p class="hint" id="token-hint">
        Find your user token on your
        <a href=${SETTINGS_URL} target="_blank" rel="noopener"
          >ListenBrainz settings page</a
        >.
      </p>`;
  }
  protected renderInfo() {
    return html`<p>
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
          show your recently played tracks on the home page when Last.fm is not
          linked
        </li>
      </ul>
      <p>
        The token stays on this device and is only sent to ListenBrainz. You can
        remove it at any time in Settings.
      </p>
      <p>If you aren't interested you can always just skip this step.</p>`;
  }
}
