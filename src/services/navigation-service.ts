import { TypedEventTarget } from './typed-event-target';

export type MenuAction = 'open' | 'close' | 'toggle';

export interface NowPlayingTitle {
  title: string | null;
  artist: string | null;
}

export interface NavigationEvents {
  /** The app should route to `path`. */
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

  /** Routes the app to `path`. Callers manage browser history themselves. */
  navigate(path: string) {
    this.emit('navigate', { path });
  }

  /** Routes to the album of `track`, replacing the current history entry. */
  showTrackAlbum(track: TrackLocation) {
    const { artist, album, id } = track;
    const path = `/letter/${artist?.letter?.escapedLetter}/artist/${artist?.escapedName}/album/${album?.escapedName}`;
    history.replaceState({}, '', `${path}?id=${id}`);
    this.navigate(path);
  }

  requestMenu(action: MenuAction = 'toggle') {
    this.emit('menu-request', { action });
  }

  /** Locks page scrolling while an overlay is open (not on now playing). */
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
