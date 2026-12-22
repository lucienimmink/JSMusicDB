import { del, get, set } from 'idb-keyval';
import { LitElement, PropertyValues, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import albumArt from '../../styles/album-art';
import { artStore } from './art-store';
import {
  albumPlaceholder,
  artistPlaceholder,
  defaultPixel,
} from './defaultart';
import { fetchArtForAlbum, fetchArtForArtist } from './fetchArt';
import sharedCache from './shared-cache';
import {
  cloudinaryImageUrl,
  isEmptyCloudinaryUrl,
} from './provider/cloudinary';

type ArtKey = {
  artist: string;
  album?: string;
  dimension: number;
};

type ArtRequest = ArtKey & {
  mbid: string;
  albumKey: string;
  generation: number;
};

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
        @error=${() => {
          this.loading = false;
          this.isDefault = true;
        }}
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
  }
  async connectedCallback() {
    super.connectedCallback();
    this.artist = this.artist === 'undefined' ? undefined : this.artist;
    this.album = this.album === 'undefined' ? undefined : this.album;
    if (!this.static) {
      resizeObserver.observe(this);
    }
    intersectionObserver.observe(this);
  }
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
    const artist = this.artist;
    if (!artist) return;
    const shown = this.art;
    if (!this.noLazy) this.loading = true;
    this.getDimensions();
    const request: ArtRequest = {
      artist,
      album: this.album,
      dimension: this.dimension,
      mbid: this.mbid,
      albumKey: this.albumKey,
      generation: ++this.artRequestGeneration,
    };
    const cacheKey = request.album
      ? `${request.artist}-${request.album}`
      : request.artist;
    await this.updateCache(cacheKey, request);
    // the image only fires load for a new source: when the art found is the
    // one already shown, as when it scrolls back into view, nothing would
    // end the loading state
    if (this._isCurrentArtRequest(request) && this.art === shown) {
      this.loading = false;
    }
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
  private async updateCache(cacheKey: string, request: ArtRequest) {
    if (sharedCache[cacheKey]) {
      if (this.isUnusableCachedArt(sharedCache[cacheKey])) {
        delete sharedCache[cacheKey];
      } else {
        if (!this._isCurrentArtRequest(request)) return;
        this.isDefault = false;
        this.art = cloudinaryImageUrl(
          sharedCache[cacheKey],
          this.ARTBASE,
          request.dimension,
          !!request.album,
        );
        this.dispatch();
        return;
      }
    }
    let cache = await this.getArt(request);
    if (cache && this.isUnusableCachedArt(cache)) {
      await this.forgetArt(request);
      cache = undefined;
    }
    if (!this._isCurrentArtRequest(request)) return;
    if (cache) {
      sharedCache[cacheKey] = cache;
      this.isDefault = false;
      this.art = cloudinaryImageUrl(
        cache,
        this.ARTBASE,
        request.dimension,
        !!request.album,
      );
      this.dispatch();
    } else {
      await this.updateArt(request);
    }
  }
  async getCachedUrl() {
    const artist = this.artist;
    if (!artist) return;
    const cacheKey = this.artKey({ artist, album: this.album });
    if (sharedCache[cacheKey]) {
      if (this.isUnusableCachedArt(sharedCache[cacheKey])) return;
      return cloudinaryImageUrl(
        sharedCache[cacheKey],
        this.ARTBASE,
        this.dimension,
        !!this.album,
      );
    }
    const cachedArt = await this.getArt({
      artist,
      album: this.album,
      dimension: this.dimension,
    });
    if (cachedArt && this.isUnusableCachedArt(cachedArt)) return;
    return cachedArt
      ? cloudinaryImageUrl(
          cachedArt,
          this.ARTBASE,
          this.dimension,
          !!this.album,
        )
      : undefined;
  }
  private isStaleCachedMp3StreamArt(art: string) {
    if (!art.startsWith(this.ARTBASE)) return false;
    try {
      return decodeURIComponent(art).includes('/data/cache/');
    } catch {
      return art.includes('/data/cache/');
    }
  }
  private isUnusableCachedArt(art: string) {
    return this.isEmptyArt(art) || this.isStaleCachedMp3StreamArt(art);
  }
  isEmptyArt(art: string) {
    return (
      !art?.trim() ||
      art.includes(`null`) ||
      isEmptyCloudinaryUrl(art, this.ARTBASE)
    );
  }
  private artKey({ artist, album }: Pick<ArtKey, 'artist' | 'album'>) {
    return album ? `${artist}-${album}` : `${artist}`;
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
  async updateArt(request: ArtRequest) {
    const { artist, album, dimension, mbid, albumKey } = request;
    let art = '';
    let isDefault = false;
    if (!album) {
      try {
        let remoteURL = await get(`remoteURL-${artist}`, this.customStore);
        if (!remoteURL) {
          remoteURL = await fetchArtForArtist(artist, mbid);
          if (remoteURL) {
            try {
              await set(`remoteURL-${artist}`, remoteURL, this.customStore);
            } catch (error) {
              console.error('Unable to cache artist artwork URL:', error);
            }
          }
        }
        if (remoteURL) {
          art = cloudinaryImageUrl(remoteURL, this.ARTBASE, dimension, false);
        }
        if (!remoteURL || this.isEmptyArt(art)) {
          art = '';
          isDefault = true;
        }
      } catch (e) {
        console.error(e);
        isDefault = true;
        art = '';
      }
      if (art) {
        sharedCache[`${artist}`] = art;
        try {
          await set(`${artist}`, art, this.customStore);
        } catch (error) {
          console.error('Unable to cache artist artwork:', error);
        }
      }
    } else {
      try {
        let remoteURL = await get(
          `remoteURL-${artist}-${album}`,
          this.customStore,
        );
        if (!remoteURL) {
          remoteURL = await fetchArtForAlbum({
            artist,
            album,
            id: mbid,
            key: albumKey,
          });
          if (remoteURL) {
            try {
              await set(
                `remoteURL-${artist}-${album}`,
                remoteURL,
                this.customStore,
              );
            } catch (error) {
              console.error('Unable to cache album artwork URL:', error);
            }
          }
        }
        if (remoteURL) {
          art = cloudinaryImageUrl(remoteURL, this.ARTBASE, dimension, true);
        }
        if (!remoteURL || this.isEmptyArt(art)) {
          art = '';
          isDefault = true;
        }
      } catch (e) {
        console.error(e);
        isDefault = true;
        art = '';
      }
      if (art) {
        sharedCache[`${artist}-${album}`] = art;
        try {
          await set(`${artist}-${album}`, art, this.customStore);
        } catch (error) {
          console.error('Unable to cache album artwork:', error);
        }
      }
    }

    if (!this._isCurrentArtRequest(request)) return;

    this.isDefault = isDefault;
    this.art = art;
    this.dispatch();
  }
}
