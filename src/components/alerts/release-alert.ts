import { Task } from '@lit/task';
import { SettingWatch } from '../../services/setting-watch';
import { LitElement, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import alert from '../../styles/alert';
import type { Release } from '../../utils/release-feed';
import { loadReleases, watchReleaseSources } from '../../utils/releases';
import { pluginContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';

@customElement('release-alert')
export default class ReleaseAlert extends LitElement {
  @property()
  artist?: string;
  private readonly releases = new Task(this, {
    task: ([artist]) => this._fetchReleases(artist),
    args: () => [this.artist],
    onError: error => console.error('Unable to load the release feed:', error),
  });
  static styles = [alert];
  protected readonly plugins = new ServiceConsumer(
    this,
    pluginContext,
    (plugins, signal) =>
      watchReleaseSources(plugins, signal, () => void this.releases.run()),
  );
  protected readonly feedSetting = new SettingWatch(
    this,
    'feed',
    () => void this.releases.run(),
    { read: false },
  );
  private async _fetchReleases(artistName?: string): Promise<Release[]> {
    return (await loadReleases(this.plugins.value)).filter(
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
