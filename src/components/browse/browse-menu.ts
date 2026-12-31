import { css, html, nothing } from 'lit';
import { customElement, query, state } from 'lit/decorators.js';
import type { PluginAlbum, PluginArtist } from '../../plugins/api.js';
import { pluginContext } from '../../services/contexts';
import { ServiceConsumer } from '../../services/service-consumer';
import pluginIcon from '../../styles/plugin-icon';
import popoverMenu from '../../styles/popover-menu';
import { albumArtistName } from '../../utils/album-info';
import type { BrowseArtist } from '../../utils/browse-index';
import { playAlbum, queueAlbum } from '../../utils/player';
import { pictureIcon } from '../icons/picture';
import { playIcon } from '../icons/play';
import { playlistsIcon } from '../icons/playlists';
import { isByPointer, openOnRelease } from '../main-menu/context-menu';
import '../album/album-art-overlay';
import type { AlbumArtOverlay } from '../album/album-art-overlay';
import { PopoverMenu } from '../main-menu/popover-menu';
import type { Album } from '../musicdb';
import {
  offeredActions,
  type OfferedAction,
  type SubjectAction,
} from '../plugins/offered-actions';
import { ToastEvent } from '../toast/toast-event';
import { albumSubject, artistSubject } from './plugin-subjects';

type Item = { artist: BrowseArtist } | { album: Album };

/** What the large art is of: an album's, or a photo of the artist. */
interface LargeArt {
  artist: string;
  album?: string;
  mbid?: string;
  key?: string;
}

/** The artist to show a photo of: there is none of Various Artists. */
const photoOf = (artist: BrowseArtist) => {
  const subject = artistSubject(artist);
  return subject && !/^various artists$/i.test(subject.name)
    ? subject
    : undefined;
};

/**
 * The menu of an artist or album in the column browser: the right mouse
 * button, holding a row, or the Menu key. The app plays and queues an album,
 * and shows its art or the artist's photo large; the rest is what plugins add to the page of an artist or album. With nothing to
 * show, or with Shift, it is the browser's own menu.
 */
@customElement('browse-menu')
export class BrowseMenu extends PopoverMenu {
  @state()
  private item?: Item;
  /** What plugins offer for it; undefined while they look. */
  @state()
  private offered?: OfferedAction[];
  /** What was last shown large. */
  @state()
  private art?: LargeArt;
  @query('album-art-overlay')
  private overlay?: AlbumArtOverlay;
  private asking?: AbortController;
  /** The row it is for, marked while it is open. */
  private row?: HTMLElement;
  /** What turned out to have nothing, after its plugins looked. */
  private readonly nothingFor = new WeakSet<object>();

  static styles = [
    popoverMenu,
    pluginIcon,
    css`
      :host {
        position: absolute;
        inset: 0 auto auto 0;
      }
      .at {
        position: absolute;
        left: var(--at-x, 0);
        top: var(--at-y, 0);
        width: 1px;
        height: 1px;
        pointer-events: none;
        anchor-name: --browse-pointer;
      }
      [popover] {
        position-anchor: --browse-pointer;
        position-area: block-end span-inline-end;
        margin: 0;
      }
      .none {
        margin: 0;
        padding: 6px 12px;
        opacity: var(--dim-opacity);
      }
    `,
  ];

  private readonly plugins = new ServiceConsumer(this, pluginContext, () => {});

  disconnectedCallback() {
    super.disconnectedCallback();
    this.asking?.abort();
    this.row?.removeAttribute('data-menu');
  }

  private _ask(item: Item, signal: AbortSignal) {
    const actions = <T>(point: 'artistActions' | 'albumActions') =>
      (this.plugins.value?.pageActions(point) ??
        []) as unknown as SubjectAction<T>[];
    if ('artist' in item) {
      const subject = artistSubject(item.artist);
      return subject
        ? offeredActions<PluginArtist>(
            actions('artistActions'),
            subject,
            signal,
          )
        : [];
    }
    return offeredActions<PluginAlbum>(
      actions('albumActions'),
      albumSubject(item.album)!,
      signal,
    );
  }

  /** Opens for a `contextmenu` event on a row, or leaves that to the browser. */
  open(e: MouseEvent, row: HTMLElement, item: Item) {
    if (e.shiftKey) return;
    const key = 'artist' in item ? item.artist : item.album;
    if (this.nothingFor.has(key)) return;
    this.asking?.abort();
    const { signal } = (this.asking = new AbortController());
    const found = this._ask(item, signal);
    const bare = 'artist' in item && !photoOf(item.artist);
    if (bare && Array.isArray(found) && !found.length) return;
    e.preventDefault();
    this.item = item;
    this.offered = Array.isArray(found) ? found : undefined;
    if (!Array.isArray(found)) {
      void found.then(offered => {
        if (signal.aborted) return;
        this.offered = offered;
        if (bare && !offered.length) this.nothingFor.add(key);
      });
    }

    this.byPointer = isByPointer(e);
    const box = this.getBoundingClientRect();
    const { left, bottom } = row.getBoundingClientRect();
    const [x, y] = this.byPointer ? [e.clientX, e.clientY] : [left, bottom];
    this.style.setProperty('--at-x', `${x - box.left}px`);
    this.style.setProperty('--at-y', `${y - box.top}px`);
    const show = async () => {
      await this.updateComplete;
      if (!this.isConnected || signal.aborted) return;
      this.row?.removeAttribute('data-menu');
      this.row = row;
      row.setAttribute('data-menu', '');
      this.menu?.showPopover?.();
    };
    if (this.byPointer) openOnRelease(e, () => void show());
    else void show();
  }

  private _toggled = (e: ToggleEvent) => {
    this._onToggle(e);
    if (e.newState === 'closed') this.row?.removeAttribute('data-menu');
  };

  private async _play(album: Album) {
    this._close();
    await playAlbum(album);
    this.dispatchEvent(new Event('playlist-change'));
  }

  private async _queue(album: Album) {
    this._close();
    this.dispatchEvent(new ToastEvent(await queueAlbum(album)));
    this.dispatchEvent(new Event('playlist-change'));
  }

  private async _showArt(art: LargeArt) {
    this._close();
    this.art = art;
    // no art in the page grows into it: the view takes the zoom away
    this.dispatchEvent(new Event('show-art'));
    await this.updateComplete;
    this.overlay?.open();
  }

  private _renderItem(icon: unknown, label: string, action: () => unknown) {
    return html`<button
      role="menuitem"
      tabindex="-1"
      @click=${() => void action()}
    >
      <span class="icon" aria-hidden="true">${icon}</span>
      <span>${label}</span>
    </button>`;
  }

  private _renderItems() {
    const { item, offered } = this;
    if (!item) return nothing;
    const added = offered?.map(({ icon, title, run }) =>
      this._renderItem(icon, title, () => {
        this._close();
        return run(this);
      }),
    );
    if ('artist' in item) {
      const photo = photoOf(item.artist);
      if (photo) {
        const { name: artist, mbid } = photo;
        return html`${this._renderItem(pictureIcon, 'Show artist photo', () =>
          this._showArt({ artist, mbid }),
        )}
        ${this._renderAdded(added)}`;
      }
      if (added?.length) return added;
      return html`<p class="none">
        ${offered ? 'Nothing for this artist' : 'Looking…'}
      </p>`;
    }
    const { album } = item;
    return html`${this._renderItem(playIcon, 'Play album', () =>
      this._play(album),
    )}
    ${this._renderItem(playlistsIcon, 'Queue album', () => this._queue(album))}
    ${this._renderItem(pictureIcon, 'Show album art', () =>
      this._showArt({
        artist: albumArtistName(album),
        album: album.name,
        mbid: album.mbid,
        key: album.key,
      }),
    )}
    ${this._renderAdded(added)}`;
  }

  /** What plugins add, under a line. */
  private _renderAdded(added: unknown[] | undefined) {
    return added?.length
      ? html`<div role="separator"></div>
          ${added}`
      : nothing;
  }

  render() {
    return html`<span class="at"></span>
      <div
        popover
        role="menu"
        tabindex="-1"
        aria-label=${this.item && 'album' in this.item ? 'Album menu' : 'Artist menu'}
        @toggle=${this._toggled}
        @keydown=${this._onKeydown}
      >
        ${this._renderItems()}
      </div>
      ${
        this.art
          ? html`<album-art-overlay
              artist=${this.art.artist}
              album=${this.art.album ?? ''}
              mbid=${this.art.mbid ?? ''}
              album-key=${this.art.key ?? ''}
            ></album-art-overlay>`
          : nothing
      }`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'browse-menu': BrowseMenu;
  }
}
