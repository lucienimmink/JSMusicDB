import { LitElement, PropertyValues, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import alert from '../../styles/alert';
import { settingsContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import { getJwt, getRSSFeed, getServer } from '../../utils/node-mp3stream';
import { getSettingByName } from '../../utils/settings';
import musicdb from '../musicdb';

interface Release {
  artist?: string;
  album?: string;
  link?: string;
}

@customElement('release-alert')
export default class ReleaseAlert extends LitElement {
  @property()
  artist?: string;
  @state()
  newReleases: Release[];
  static get styles() {
    return [alert];
  }
  protected readonly settingsService = new ServiceConsumer(
    this,
    settingsContext,
    (settings, signal) => {
      settings.on('change', () => void this._updateFeed(), { signal });
    },
  );
  constructor() {
    super();
    this.newReleases = [];
  }
  connectedCallback() {
    super.connectedCallback();
    this._updateFeed();
  }
  async _updateFeed() {
    const feedURL = await getSettingByName('feed');
    if (feedURL) {
      const jwt = await getJwt();
      const server = await getServer();
      if (jwt && server) {
        const list: Release[] = [];
        const feed = await getRSSFeed(server, jwt, feedURL);
        const parser = new DOMParser();
        const doc = parser.parseFromString(feed, 'application/xml');
        const items = doc.querySelectorAll('item');
        const mdb = await musicdb;
        items.forEach(item => {
          const release = item.querySelector('title')?.textContent;
          const splitted = release?.split('-');
          const artist = splitted?.splice(0, 1)[0].trim();
          const album = splitted?.join('-').trim();
          const link = item.querySelector('link')?.textContent;
          const mbdArtist = artist ? mdb.getArtistByName(artist) : undefined;
          if (this.artist === mbdArtist?.escapedName) {
            list.push({ artist, album, link });
          }
        });
        this.newReleases = list;
      }
    } else {
      this.newReleases = [];
    }
  }
  private _renderRelease(release: Release) {
    return html`New release found:
      <a .href="${release.link}" rel="noopener" target="_blank"
        >${release.album}</a
      >
      <br />`;
  }
  protected willUpdate(_changedProperties: PropertyValues<this>): void {
    if (_changedProperties.has('artist')) {
      this._updateFeed();
    }
  }
  render() {
    return html` ${
      this.newReleases.length > 0
        ? html`
            <div class="alert alert-new-release">
              ${this.newReleases.map(
                (release: Release) => html`${this._renderRelease(release)}`,
              )}
            </div>
          `
        : nothing
    }`;
  }
}
