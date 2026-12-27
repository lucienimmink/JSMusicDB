import { del, get, set } from 'idb-keyval';
import { LitElement, PropertyValues, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import albumArt from '../../styles/album-art';
import { artName } from '../../utils/editions';
import {
  artEvents,
  artStore,
  findAlbumArtUrl,
  findArtistArtUrl,
} from './art-store';
import {
  albumPlaceholder,
  artistPlaceholder,
  defaultPixel,
} from './defaultart';
import sharedCache from './shared-cache';
import {
  cloudinaryImageUrl,
  isEmptyCloudinaryUrl,
} from './provider/cloudinary';

type ArtKey = {
  artist: string;
  album?: string;
  albumKey: string;
  dimension: number;
};

type ArtRequest = ArtKey & {
  mbid: string;
  generation: number;
};

/** Art that wouldn't load and was looked up again, once a session. */
const retried = new Set<string>();

const resizeObserver = new ResizeObserver(entries => {
  for (const entry of entries) {
    const element = entry.target as HTMLElement;
    const width = Math.round(entry.contentRect.width);
    // hidden, as in a closed dialog: keep the size it had
    if (!width) continue;
    const dimension = String(width);
    if (element.getAttribute('dimension') !== dimension) {
      element.setAttribute('dimension', dimension);
    }
  }
});

export const SLEEPTIMER = 500;

const intersectionObserver = new IntersectionObserver(
  entries => {
    for (const entry of entries) {
      entry.target.setAttribute('visible', entry.isIntersecting.toString());
    }
  },
  {
    rootMargin: '250px 0px',
  },
);

@customElement('album-art')
export class AlbumArt extends LitElement {
  /** The art's URL; empty when there is none and the placeholder shows. */
  @property()
  art = defaultPixel;
  @property()
  objectFit = 'cover';
  @property()
  album?: string;
  @property()
  artist?: string;
  @property({ type: Boolean })
  static = false;
  @property({ type: Boolean })
  transparent = false;
  @property({ type: Number })
  dimension = 300;
  @property({ type: Boolean, attribute: 'no-lazy' })
  noLazy = false;
  @property()
  visible = 'false';
  @property()
  mbid = '';
  /**
   * The album's key in the collection: the server names art for an album
   * without a MusicBrainz ID after it.
   */
  @property({ attribute: 'album-key' })
  albumKey = '';
  /**
   * Art to show as it is, such as the cover that came with dropped files:
   * no provider is asked while it is set.
   */
  @property({ attribute: false })
  src?: string;
  @state()
  loading = false;
  @state()
  isDefault = false;
  private artRequestGeneration = 0;
  /** Resolves once there is art to show, or the placeholder instead. */
  private readonly artReady = Promise.withResolvers<void>();
  private readonly customStore = artStore;

  ARTBASE = `https://res.cloudinary.com/jsmusicdb-com/image/fetch/f_auto,q_auto`;

  static styles = [albumArt];
  public getDimensions() {
    this.dimension =
      Number(this.shadowRoot?.querySelector('img')?.getAttribute('width')) ||
      this.dimension;
  }
  async willUpdate(changedProperties: PropertyValues) {
    if (this.src) {
      if (this.art !== this.src) {
        this.artRequestGeneration++;
        this.isDefault = false;
        this.loading = false;
        this.art = this.src;
        this.dispatch();
      }
      return;
    }
    if (!this.artist || this.artist === 'undefined') return;

    const artPropertiesChanged =
      !this.hasUpdated ||
      (changedProperties.has('src') && !!changedProperties.get('src')) ||
      changedProperties.has('artist') ||
      changedProperties.has('album') ||
      changedProperties.has('mbid') ||
      changedProperties.has('albumKey') ||
      changedProperties.has('dimension') ||
      changedProperties.has('noLazy');
    const becameVisible =
      changedProperties.has('visible') && this.visible === 'true';
    if (!this.noLazy && this.visible !== 'true') return;
    if (!artPropertiesChanged && !becameVisible) return;

    const cached = await this.getCachedUrl();
    if (this.art === cached && (becameVisible || !artPropertiesChanged)) return;

    this.initArt();
  }
  protected updated() {
    if (this.isDefault || this.art !== defaultPixel) this.artReady.resolve();
  }
  render() {
    const alt = `${this.artist}${this.album ? ` - ${this.album}` : ''}`;
    if (this.isDefault) {
      return html`<svg
        class="default ${this.transparent ? 'transparent' : ''}"
        viewBox="0 0 128 128"
        role="img"
        aria-label=${alt}
        width=${this.dimension}
        height=${this.dimension}
      >
        ${this.album ? albumPlaceholder : artistPlaceholder}
      </svg>`;
    }
    return html`
      <img
        src="${this.art}"
        alt=${alt}
        style=${styleMap({ objectFit: this.objectFit })}
        @load=${() => {
          this.loading = false;
        }}
        @error=${this._onError}
        class="${this.transparent ? 'transparent ' : ''} ${
          this.loading ? 'loading' : ''
        }"
        width="${this.dimension}"
        height="${this.dimension}"
        crossorigin="anonymous"
        decoding="async"
        fetchpriority=${this.noLazy ? 'high' : 'auto'}
      />
    `;
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    resizeObserver.unobserve(this);
    intersectionObserver.unobserve(this);
    artEvents.removeEventListener('clear', this._onClear);
  }
  async connectedCallback() {
    super.connectedCallback();
    this.artist = this.artist === 'undefined' ? undefined : this.artist;
    this.album = this.album === 'undefined' ? undefined : this.album;
    if (!this.static) {
      resizeObserver.observe(this);
    }
    intersectionObserver.observe(this);
    artEvents.addEventListener('clear', this._onClear);
  }
  /** All art was cleared: what is in view now, the rest once it is. */
  private readonly _onClear = () => {
    if (this.src || !this.artist) return;
    if (this.noLazy || this.visible === 'true') void this.initArt();
  };
  /**
   * The image is gone, or doesn't load now: the placeholder, and once a
   * session a new lookup, as the art may have moved. What is kept stays when
   * there is nothing else, for when this was the network.
   */
  private readonly _onError = async () => {
    this.loading = false;
    this.isDefault = true;
    const request = this._request();
    if (this.src || !request || navigator.onLine === false) return;
    const failed = this.artKey(request);
    if (retried.has(failed)) return;
    retried.add(failed);
    await this.updateArt(request, true);
  };
  /**
   * Resolves once the art, or the default art, is drawn, for a view
   * transition to wait for before it takes its picture of the page. Until
   * then the image is a transparent pixel.
   */
  async shown(): Promise<void> {
    await this.artReady.promise;
    await this.updateComplete;
    await this.renderRoot
      .querySelector('img')
      ?.decode()
      .catch(() => {});
  }
  dispatch() {
    const evt = new CustomEvent('art', {
      detail: { art: this.art },
      bubbles: true,
      composed: true,
    });
    this.dispatchEvent(evt);
  }
  async initArt() {
    if (!this.artist) return;
    const shown = this.art;
    if (!this.noLazy) this.loading = true;
    this.getDimensions();
    const request = this._request()!;
    const known = await this.getCachedUrl();
    if (!this._isCurrentArtRequest(request)) return;
    if (known) this._show(known);
    else await this.updateArt(request);
    // the image only fires load for a new source: when the art found is the
    // one already shown, as when it scrolls back into view, nothing would
    // end the loading state
    if (this._isCurrentArtRequest(request) && this.art === shown) {
      this.loading = false;
    }
  }
  /** What to look up now, which outdates every request before it. */
  private _request(): ArtRequest | undefined {
    if (!this.artist) return undefined;
    return {
      artist: this.artist,
      album: this.album,
      dimension: this.dimension,
      mbid: this.mbid,
      albumKey: this.albumKey,
      generation: ++this.artRequestGeneration,
    };
  }
  private _show(art: string) {
    this.isDefault = !art;
    // the placeholder has nothing to load
    if (!art) this.loading = false;
    this.art = art;
    this.dispatch();
  }
  private _isCurrentArtRequest(request: ArtRequest) {
    return (
      request.generation === this.artRequestGeneration &&
      request.artist === this.artist &&
      request.album === this.album &&
      request.mbid === this.mbid &&
      request.albumKey === this.albumKey &&
      request.dimension === this.dimension
    );
  }
  /** The art as it is kept, at the size it is shown; none when unknown. */
  async getCachedUrl() {
    const artist = this.artist;
    if (!artist) return;
    const { album, albumKey, dimension } = this;
    const key = { artist, album, albumKey, dimension };
    const cacheKey = this.artKey(key);
    const kept: string | undefined =
      sharedCache[cacheKey] ?? (await this.getArt(key));
    if (!kept) return;
    if (this.isEmptyArt(kept)) {
      await this.forgetArt(key);
      return;
    }
    sharedCache[cacheKey] = kept;
    return cloudinaryImageUrl(kept, this.ARTBASE, dimension, !!album);
  }
  isEmptyArt(art: string) {
    return (
      !art?.trim() ||
      art.includes(`null`) ||
      isEmptyCloudinaryUrl(art, this.ARTBASE)
    );
  }
  private artKey({
    artist,
    album,
    albumKey,
  }: Pick<ArtKey, 'artist' | 'album' | 'albumKey'>) {
    return artName(artist, album, albumKey);
  }
  async getArt(key: ArtKey) {
    return await get(this.artKey(key), this.customStore);
  }
  private async forgetArt(key: ArtKey) {
    const cacheKey = this.artKey(key);
    delete sharedCache[cacheKey];
    try {
      await Promise.all([
        del(cacheKey, this.customStore),
        del(`remoteURL-${cacheKey}`, this.customStore),
      ]);
    } catch (error) {
      console.error('Unable to clear cached artwork:', error);
    }
  }
  /** Looks the art up; `fresh` also when it is known, and then keeps to it
   * unless there is other art. */
  async updateArt(request: ArtRequest, fresh = false) {
    const { artist, album, dimension, mbid, albumKey } = request;
    let art = '';
    try {
      const found = album
        ? await findAlbumArtUrl({ artist, album, mbid, key: albumKey }, fresh)
        : await findArtistArtUrl(artist, mbid, fresh);
      if (found) {
        art = cloudinaryImageUrl(found, this.ARTBASE, dimension, !!album);
      }
      if (this.isEmptyArt(art)) art = '';
    } catch (error) {
      console.error(error);
    }
    if (art) {
      const cacheKey = this.artKey(request);
      sharedCache[cacheKey] = art;
      try {
        await set(cacheKey, art, this.customStore);
      } catch (error) {
        console.error('Unable to cache artwork:', error);
      }
    }
    if (!this._isCurrentArtRequest(request)) return;
    // the same art that just failed: the placeholder stays
    if (fresh && (!art || art === this.art)) return;
    this._show(art);
  }
}
