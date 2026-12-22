import Album from '@addasoft/musicdbcore/models/Album';
import { html, LitElement, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import smallMuted from '../../styles/small-muted';
import itemInList from '../../styles/item-in-list';
import albumArtTransition from '../../styles/album-art-transition';
import { albumArtistName, artistName } from '../../utils/album-info';

@customElement('album-in-list')
export class AlbumInList extends LitElement {
  static styles = [smallMuted, itemInList, albumArtTransition];
  @property({ attribute: false })
  album: Album | undefined;

  render() {
    return html`
      ${
        this.album
          ? html`
              <app-link
                flex
                text
                href="/letter/${
                  this.album?.artist?.letter?.escapedLetter
                }/artist/${
                  this.album?.artist?.escapedName
                }/album/${this?.album?.escapedName}"
              >
                <album-art
                  part="album-art"
                  artist=${ifDefined(artistName(this.album?.artist) || undefined)}
                  album="${this.album?.name}"
                  mbid="${this.album?.mbid}"
                  album-key="${this.album?.key ?? ''}"
                  dimension="50"
                  no-lazy
                  static
                ></album-art>
                <div class="details">
                  <span class="artist">${this.album.name}</span>
                  <span class="small muted"
                    >${albumArtistName(this.album)}</span
                  >
                </div>
              </app-link>
            `
          : nothing
      }
    `;
  }
}
