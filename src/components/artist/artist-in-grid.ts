import Artist from '@addasoft/musicdbcore/models/Artist';
import { html, LitElement, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';

import smallMuted from '../../styles/small-muted';
import panel from '../../styles/panel';
import frostedGlass from '../../styles/frosted-glass';
import gridItem from '../../styles/grid-item';
import { artistName } from '../../utils/album-info';

@customElement('artist-in-grid')
export class ArtistInGrid extends LitElement {
  static styles = [smallMuted, gridItem, panel, frostedGlass];
  @property({ attribute: false })
  artist: Artist | undefined;

  render() {
    return html`
      ${
        this.artist
          ? html`
              <app-link
                href="/letter/${this.artist?.letter?.escapedLetter}/artist/${
                  this.artist.escapedName
                }"
              >
                <div class="panel">
                  <album-art
                    artist="${artistName(this.artist)}"
                    mbid="${this.artist.mbid}"
                  ></album-art>
                  <div class="panel-info frosted-glass color-type-primary-alt">
                    <span>${artistName(this.artist)}</span>
                    <span class="small muted"
                      >Albums: ${this.artist?.albums?.length}</span
                    >
                  </div>
                </div>
              </app-link>
            `
          : nothing
      }
    `;
  }
}
