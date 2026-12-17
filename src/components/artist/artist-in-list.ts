import Artist from '@addasoft/musicdbcore/models/Artist';
import { html, LitElement, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import smallMuted from '../../styles/small-muted';
import itemInList from '../../styles/item-in-list';
import { artistName } from '../../utils/album-info';

@customElement('artist-in-list')
export class AlbumInList extends LitElement {
  static styles = [smallMuted, itemInList];
  @property({ attribute: false })
  artist: Artist | undefined;

  render() {
    return html`
      ${
        this.artist
          ? html`
              <app-link
                flex
                text
                href="/letter/${this.artist?.letter?.escapedLetter}/artist/${
                  this.artist.escapedName
                }"
              >
                <album-art
                  artist="${artistName(this.artist)}"
                  mbid="${this.artist.mbid}"
                  dimension="50"
                  no-lazy
                  static
                ></album-art>
                <div class="details">
                  <span class="artist">${artistName(this.artist)}</span>
                  <span class="small muted"
                    >Albums: ${this.artist?.albums?.length}</span
                  >
                </div>
              </app-link>
            `
          : nothing
      }
    `;
  }
}
