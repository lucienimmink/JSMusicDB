import type { LitElement } from 'lit';
import { SettingWatch } from '../../services/setting-watch';
import { playerContext } from '../../services/contexts';
import type {
  PlayerService,
  PlayerTrackUpdate,
} from '../../services/player-service';
import { ServiceConsumer } from '../../services/service-consumer';
import { followScroll } from '../../utils/follow-scroll';
import { DEFAULT_SETTINGS } from '../../utils/settings';
import musicdb, { type Track } from '../musicdb';
import type { Selection } from './pending-focus';

const same = (a: Selection | undefined, b: Selection) =>
  !!a && a.artist === b.artist && a.album === b.album;

/**
 * Whether the browser may go to what plays: only from the album that played
 * before it. Someone who went to another artist or album is looking for
 * something, and stays there until they are back at what plays.
 */
export class PlayingPlace {
  private playing?: Selection;
  /** Where the browser was when what plays changed: it is still to go. */
  private from?: Selection;

  /** Whether it may go to `target`, which plays now, from what it shows. */
  leadsTo(target: Selection, shown: Selection) {
    const isHome =
      !this.playing || same(this.playing, shown) || same(this.from, shown);
    if (!same(this.playing, target)) {
      this.playing = target;
      this.from = isHome ? shown : undefined;
    }
    return isHome;
  }

  /** The page was opened by a link: that is not where the music is. */
  stayAway(target: Selection) {
    this.playing = target;
    this.from = undefined;
  }

  /** Another artist or album was selected: it has gone, or went elsewhere. */
  selectionChanged() {
    this.from = undefined;
  }
}

export interface FollowTrackOptions {
  /** The selection the host shows. */
  selection: () => Selection;
  /** Whether the page may go from its selection to the album that plays. */
  mayGo: (target: Selection, opening: boolean) => boolean;
  /** Selects an album, without a history entry of its own. */
  select: (selection: Selection) => void;
  /**
   * Shows the selected artist and album and the track in their columns,
   * once the selection is rendered.
   */
  reveal: (trackId: string, behavior: ScrollBehavior) => void;
}

/**
 * Following the playing track, when Preferences say so: selects its album,
 * and once that shows, scrolls each column so the artist, the album and the
 * track are all in view. Opening the page jumps there; a change of track
 * scrolls smoothly.
 */
export class FollowTrack {
  private enabled: boolean = DEFAULT_SETTINGS.followTrack;
  /** The playing track to show once its album is selected and rendered. */
  private pending?: Selection & { id: string; smooth: boolean };
  private followedId: string | undefined;
  private readonly playback: ServiceConsumer<PlayerService>;

  constructor(
    private readonly host: LitElement,
    private readonly options: FollowTrackOptions,
  ) {
    this.playback = new ServiceConsumer(
      host,
      playerContext,
      (playback, signal) => {
        playback.on('track-change', this.trackChanged, { signal });
      },
    );
    new SettingWatch(host, 'followTrack', (followTrack, opening) => {
      this.enabled = !!followTrack;
      if (!this.enabled) return;
      // opening the page jumps there; turning it on follows from now
      if (!opening) this.followedId = undefined;
      const track = this.playback.value?.currentTrack;
      void this.follow(track, opening ? { opening } : undefined);
    });
  }

  private trackChanged = ({ track }: PlayerTrackUpdate) => {
    if (!this.enabled || !track?.id || track.id === this.followedId) return;
    void this.follow(track, { smooth: this.followedId !== undefined });
  };

  private async follow(
    track: Track | undefined,
    { smooth = false, opening = false } = {},
  ) {
    if (!track?.id) return;
    this.followedId = track.id;
    // the player's track is a copy: the library's knows its album artist
    const album = (await musicdb).tracks[track.id]?.album ?? track.album;
    const artist = album?.artist?.escapedName;
    if (!album || !artist) return;
    const target = { artist, album: album.escapedName };
    const shown = this.options.selection();
    const isShown =
      shown.artist === target.artist && shown.album === target.album;
    if (!this.options.mayGo(target, opening) && !isShown) return;
    this.pending = { ...target, id: track.id, smooth };
    if (isShown) {
      this.host.requestUpdate();
    } else {
      this.options.select(target);
    }
  }

  /**
   * Reveals the track waiting for its album, once that album is rendered:
   * call after each render, with which part of the selection it changed.
   */
  revealPending(changed: (property: keyof Selection) => boolean) {
    const pending = this.pending;
    if (!pending) return;
    const shown = this.options.selection();
    if (pending.artist !== shown.artist || pending.album !== shown.album) {
      // browsing elsewhere in the meantime cancels it
      if (changed('artist') || changed('album')) this.pending = undefined;
      return;
    }
    this.pending = undefined;
    // a change of track animates; opening the page does not
    const behavior = pending.smooth ? followScroll(this.host) : 'auto';
    this.options.reveal(pending.id, behavior);
  }
}
