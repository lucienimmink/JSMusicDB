import { del, get, set } from 'idb-keyval';
import { LitElement, PropertyValues, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { styleMap } from 'lit/directives/style-map.js';
import albumArt from '../../styles/album-art';
import { artName } from '../../utils/editions';
import {
  type FindOptions,
  artEvents,
  artStore,
  findAlbumArtUrl,
  findArtistArtUrl,
  foundArtUrl,
} from './art-store';
import { anySize, loadImage, type Loaded } from './load-image';
import '../loading-indicator/loading-indicator';
import {
  albumPlaceholder,
  artistPlaceholder,
  defaultPixel,
} from './defaultart';
import { isDirectArt, isDirectUrl } from './direct-art';
import { serverArtFailed, serverArtUrl } from './server-art';
import sharedCache from './shared-cache';
import {
  CLOUDINARY,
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
  signal: AbortSignal;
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

/** How long art shows from elsewhere before Cloudinary is asked again. */
const RETRY_AFTER = 60_000;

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
  /** The image that shows: the art, once it has loaded. */
  @state()
  private source = defaultPixel;
  /** What that image is of. */
  private sourceOf = '';
  private artRequestGeneration = 0;
  /** Stops the request that runs. */
  private stop?: AbortController;
  /** Whether a request was stopped before it was done. */
  private interrupted = false;
  /** Whether art that wouldn't load was already looked up again. */
  private retried = false;
  /** Resolves once there is art to show, or the placeholder instead. */
  private readonly artReady = Promise.withResolvers<void>();
  private readonly customStore = artStore;

  ARTBASE = CLOUDINARY;

  static styles = [albumArt];
  public getDimensions() {
    this.dimension =
      Number(this.shadowRoot?.querySelector('img')?.getAttribute('width')) ||
      this.dimension;
  }
  async willUpdate(changedProperties: PropertyValues) {
    if (this.src) {
      if (this.art !== this.src) {
        this._interrupt();
        this.source = this.src;
        this.sourceOf = '';
        this.isDefault = false;
        this.loading = false;
        this.art = this.src;
        this.dispatch();
      }
      return;
    }
    if (!this.artist || this.artist === 'undefined') return;

    // a page that opens shows the art at the size it has, such as the cover
    // that was clicked, until its own size is there
    if (this.source === defaultPixel && !this.isDefault) {
      const name = artName(this.artist, this.album, this.albumKey);
      const other = anySize.get(name);
      if (other) {
        this.source = other;
        this.sourceOf = name;
      }
    }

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
    if (!this._isWanted()) {
      this._interrupt();
      return;
    }
    if (!artPropertiesChanged && !becameVisible) return;

    const cached = await this.getCachedUrl();
    if (this.source === cached && (becameVisible || !artPropertiesChanged))
      return;

    void this.initArt();
  }
  protected updated() {
    if ((this.isDefault && !this.loading) || this.source !== defaultPixel) {
      this.artReady.resolve();
    }
  }
  render() {
    const alt = `${this.artist}${this.album ? ` - ${this.album}` : ''}`;
    const spinner = this.loading
      ? html`<loading-indicator aria-hidden="true"></loading-indicator>`
      : nothing;
    if (this.isDefault) {
      return html`<svg
          class="default ${this.transparent ? 'transparent' : ''} ${
            this.loading ? 'loading' : ''
          }"
          viewBox="0 0 128 128"
          role="img"
          aria-label=${alt}
          width=${this.dimension}
          height=${this.dimension}
        >
          ${this.album ? albumPlaceholder : artistPlaceholder}</svg
        >${spinner}`;
    }
    return html`
      <img
        src="${this.source}"
        alt=${alt}
        style=${styleMap({ objectFit: this.objectFit })}
        @error=${this._onError}
        class="${this.transparent ? 'transparent ' : ''} ${
          this.loading ? 'loading' : ''
        }"
        width="${this.dimension}"
        height="${this.dimension}"
        crossorigin="anonymous"
        decoding="async"
        fetchpriority=${this.noLazy ? 'high' : 'auto'}
      />${spinner}
    `;
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    resizeObserver.unobserve(this);
    intersectionObserver.unobserve(this);
    artEvents.removeEventListener('clear', this._onClear);
    this._interrupt();
    // back on the page it is looked at again
    if (!this.noLazy) this.visible = 'false';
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
    if (this.interrupted && this.noLazy) void this.initArt();
  }
  /** All art was cleared: what is in view now, the rest once it is. */
  private readonly _onClear = () => {
    if (this.src || !this.artist) return;
    this.sourceOf = '';
    if (this._isWanted()) void this.initArt();
  };
  /** On the page and in view, or near it; or art the page is about. */
  private _isWanted() {
    return this.isConnected && (this.noLazy || this.visible === 'true');
  }
  /** Stops what is asked for, which is asked anew once it is wanted. */
  private _interrupt() {
    this.artRequestGeneration++;
    if (!this.stop) return;
    this.stop.abort();
    this.stop = undefined;
    this.interrupted = true;
    this.loading = false;
  }
  private readonly _onError = () => {
    const request = this.src ? undefined : this._request();
    if (request) void this._onMissing(request);
    else this.isDefault = true;
  };
  /**
   * The image is refused, or doesn't load now: the placeholder, and a lookup
   * for other art. That is kept in its place only when it was refused.
   */
  private async _onMissing(request: ArtRequest, refused = false) {
    this.loading = false;
    this.isDefault = true;
    anySize.delete(this.artKey(request));
    this.source = defaultPixel;
    this.sourceOf = '';
    if (this.retried || navigator.onLine === false) return;
    this.retried = true;
    const avoid = await foundArtUrl(this.artKey(request));
    await this.updateArt(request, { fresh: true, avoid, keep: refused });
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
    if (!this.artist) return;
    if (!this._isWanted()) {
      this.interrupted = true;
      return;
    }
    this.retried = false;
    this.getDimensions();
    const request = this._request()!;
    // another size of what shows takes its place unseen, and art the page is
    // about shows the last one until then
    const shows = this.source !== defaultPixel;
    this.loading = !(
      shows &&
      (this.noLazy || this.sourceOf === this.artKey(request))
    );
    const known = await this.getCachedUrl(true);
    if (!this._isCurrentArtRequest(request)) return;
    if (known) await this._show(known, request);
    else await this.updateArt(request);
    if (!this._isCurrentArtRequest(request)) return;
    this.stop = undefined;
    this.loading = false;
  }
  /** What to look up now, which stops and outdates the request before it. */
  private _request(): ArtRequest | undefined {
    if (!this.artist) return undefined;
    this.stop?.abort();
    this.stop = new AbortController();
    this.interrupted = false;
    return {
      artist: this.artist,
      album: this.album,
      dimension: this.dimension,
      mbid: this.mbid,
      albumKey: this.albumKey,
      generation: ++this.artRequestGeneration,
      signal: this.stop.signal,
    };
  }
  /** Shows the art once it has loaded, or the placeholder without any. */
  private async _show(art: string, request: ArtRequest) {
    this.art = art;
    this.isDefault = !art;
    this.dispatch();
    if (!art) {
      this.source = defaultPixel;
      this.sourceOf = '';
      return;
    }
    const how = { signal: request.signal, first: this.noLazy };
    const load = (url: string) =>
      loadImage(url, how).catch((): Loaded => 'failed');
    let source = art;
    let loads = await load(source);
    const isServers = !art.startsWith(this.ARTBASE) && !isDirectUrl(art);
    if (loads !== 'loaded' && isServers) {
      // the server's own, which it no longer has or can't give now
      if (!this._isCurrentArtRequest(request)) return;
      const name = this.artKey(request);
      await serverArtFailed(name, loads === 'refused');
      art = cloudinaryImageUrl(
        sharedCache[name],
        this.ARTBASE,
        request.dimension,
        !!request.album,
      );
      source = art;
      loads = await load(source);
      if (!this._isCurrentArtRequest(request)) return;
      this.art = art;
      this.dispatch();
    }
    if (loads === 'failed' && !this.retried) {
      // Cloudinary can fail to get art that is there, and then keeps to that
      // for a while: from where it was found, for now
      const found = await foundArtUrl(this.artKey(request)).catch(() => '');
      if (found && !isDirectArt(found) && (await load(found)) === 'loaded') {
        source = found;
        loads = 'loaded';
      }
    }
    if (!this._isCurrentArtRequest(request)) return;
    if (loads !== 'loaded') {
      await this._onMissing(request, loads === 'refused');
      return;
    }
    this.loading = false;
    this._setSource(source, request);
    if (source !== art) {
      this.art = source;
      this.dispatch();
      this._retryLater(art, request);
    }
  }
  private _setSource(source: string, request: ArtRequest) {
    this.source = source;
    this.sourceOf = this.artKey(request);
    anySize.set(this.sourceOf, source);
  }
  /**
   * Cloudinary's image is preferred, as it has the right size and a better
   * format: while the art shows from elsewhere it is asked for now and then,
   * and takes its place unseen. Art that comes into view asks for it anyway.
   */
  private _retryLater(art: string, request: ArtRequest) {
    const isShown = () =>
      this._isCurrentArtRequest(request) && this._isWanted();
    setTimeout(async () => {
      if (!isShown()) return;
      this.stop = new AbortController();
      const { signal } = this.stop;
      const loads = await loadImage(art, { signal }).catch(() => 'failed');
      if (!isShown()) return;
      this.stop = undefined;
      if (loads !== 'loaded') {
        this._retryLater(art, request);
        return;
      }
      this._setSource(art, request);
      this.art = art;
      this.dispatch();
    }, RETRY_AFTER);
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
  /**
   * The art as it is kept, at the size it is shown; none when unknown. The
   * server's own goes before Cloudinary's; `mayAsk` when it is not known
   * whether the server has it at this size.
   */
  async getCachedUrl(mayAsk = false) {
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
    return (
      (await serverArtUrl(cacheKey, dimension, mayAsk)) ||
      cloudinaryImageUrl(kept, this.ARTBASE, dimension, !!album)
    );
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
  async updateArt(request: ArtRequest, options: FindOptions = {}) {
    const { artist, album, dimension, mbid, albumKey, signal } = request;
    const { fresh = false, keep = true } = options;
    const how = { ...options, signal, first: this.noLazy };
    let art = '';
    let kept = '';
    try {
      const found = album
        ? await findAlbumArtUrl({ artist, album, mbid, key: albumKey }, how)
        : await findArtistArtUrl(artist, mbid, how);
      if (found) {
        art = cloudinaryImageUrl(found, this.ARTBASE, dimension, !!album);
        kept = isDirectArt(found) ? found : art;
      }
      if (this.isEmptyArt(art)) art = '';
    } catch (error) {
      if (signal.aborted) return;
      // nobody has art for it: the default shows, and that is no fault
      if (!(error instanceof AggregateError)) console.error(error);
    }
    if (art && keep) {
      const cacheKey = this.artKey(request);
      sharedCache[cacheKey] = kept;
      try {
        await set(cacheKey, kept, this.customStore);
      } catch (error) {
        console.error('Unable to cache artwork:', error);
      }
      art = (await serverArtUrl(cacheKey, dimension, true)) || art;
    }
    if (!this._isCurrentArtRequest(request)) return;
    // the same art that just failed: the placeholder stays
    if (fresh && (!art || art === this.art)) return;
    await this._show(art, request);
  }
}
