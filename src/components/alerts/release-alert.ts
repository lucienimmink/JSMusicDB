import { Task } from '@lit/task';
import { LitElement, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import alert from '../../styles/alert';
import { settingsContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import { getJwt, getRSSFeed, getServer } from '../../utils/node-mp3stream';
import { parseReleaseFeed, type Release } from '../../utils/release-feed';
import { getSettingByName } from '../../utils/settings';
import musicdb from '../musicdb';

@customElement('release-alert')
export default class ReleaseAlert extends LitElement {
  @property()
  artist?: string;
  private readonly releases = new Task(this, {
    task: ([artist]) => this._fetchReleases(artist),
    args: () => [this.artist],
    onError: error => console.error('Unable to load the release feed:', error),
  });
  static get styles() {
    return [alert];
  }
  protected readonly settingsService = new ServiceConsumer(
    this,
    settingsContext,
    (settings, signal) => {
      settings.on('change', () => void this.releases.run(), { signal });
    },
  );
  private async _fetchReleases(artistName?: string): Promise<Release[]> {
    const feedURL = await getSettingByName('feed');
    if (!feedURL) return [];
    const [jwt, server] = await Promise.all([getJwt(), getServer()]);
    if (!jwt || !server) return this.releases.value ?? [];
    const [feed, mdb] = await Promise.all([
      getRSSFeed(server, jwt, feedURL),
      musicdb,
    ]);
    return parseReleaseFeed(feed, mdb).filter(
      ({ artistKey }) => artistKey === artistName,
    );
  }
  private _renderRelease(release: Release) {
    return html`New release found:
      <a href=${ifDefined(release.link)} rel="noopener" target="_blank"
        >${release.album}</a
      >
      <br />`;
  }
  render() {
    const releases = this.releases.value ?? [];
    return html` ${
      releases.length > 0
        ? html`
            <div class="alert alert-new-release">
              ${releases.map(
                (release: Release) => html`${this._renderRelease(release)}`,
              )}
            </div>
          `
        : nothing
    }`;
  }
}
