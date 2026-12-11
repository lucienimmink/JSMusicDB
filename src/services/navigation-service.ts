import { browseUrl } from '../utils/browse-index';
import { TypedEventTarget } from './typed-event-target';

export type MenuAction = 'open' | 'close' | 'toggle';

export interface NowPlayingTitle {
  title: string | null;
  artist: string | null;
}

export interface NavigationEvents {
  navigate: { path: string };
  'menu-request': { action: MenuAction };
  'title-change': NowPlayingTitle;
}

interface TrackLocation {
  id?: string;
  artist?: {
    letter?: { escapedLetter?: string } | null;
    escapedName?: string;
  } | null;
  album?: { escapedName?: string } | null;
}

export class NavigationService extends TypedEventTarget<NavigationEvents> {
  constructor(private readonly root: () => HTMLElement | undefined) {
    super();
  }

  navigate(path: string) {
    this.emit('navigate', { path });
  }

  showTrackAlbum(track: TrackLocation) {
    const { artist, album, id } = track;
    // the column browser selects the track's album artist and album instead
    if (/^\/browse(\/|$)/.test(globalThis.location?.pathname ?? '')) {
      const path = browseUrl(artist?.escapedName, album?.escapedName);
      history.replaceState({ path }, '', path);
      this.navigate(path);
      return;
    }
    const path = `/letter/${artist?.letter?.escapedLetter}/artist/${artist?.escapedName}/album/${album?.escapedName}`;
    history.replaceState({}, '', `${path}?id=${id}`);
    this.navigate(path);
  }

  requestMenu(action: MenuAction = 'toggle') {
    this.emit('menu-request', { action });
  }

  setScrollLocked(locked: boolean) {
    const html = this.root();
    if (!html || html.classList.contains('np')) return;
    html.classList.toggle('noscroll', locked);
  }

  setNowPlayingTitle(title: NowPlayingTitle) {
    this.emit('title-change', title);
  }
}

export const navigationService = new NavigationService(() =>
  typeof document === 'undefined' ? undefined : document.documentElement,
);
