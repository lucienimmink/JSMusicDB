import type { LitElement, ReactiveController } from 'lit';
import { playerContext, settingsContext } from '../../services/contexts';
import type {
  PlayerService,
  PlayerTrackUpdate,
} from '../../services/player-service';
import type { SettingChange } from '../../services/settings-service';
import { ServiceConsumer } from '../../services/service-consumer';
import { followScroll } from '../../utils/follow-scroll';
import { DEFAULT_SETTINGS, getSettingByName } from '../../utils/settings';
import musicdb, { type Track } from '../musicdb';
import type { Selection } from './pending-focus';

export interface FollowTrackOptions {
  /** The selection the host shows. */
  selection: () => Selection;
  /** Whether a link opened the page at its selection, which then stays. */
  linked: () => boolean;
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
export class FollowTrack implements ReactiveController {
  private enabled: boolean = DEFAULT_SETTINGS.followTrack;
  /** The playing track to show once its album is selected and rendered. */
  private pending?: Selection & { id: string; smooth: boolean };
  private followedId: string | undefined;
  private readonly playback: ServiceConsumer<PlayerService>;

  constructor(
    private readonly host: LitElement,
    private readonly options: FollowTrackOptions,
  ) {
    host.addController(this);
    this.playback = new ServiceConsumer(
      host,
      playerContext,
      (playback, signal) => {
        playback.on('track-change', this.trackChanged, { signal });
      },
    );
    new ServiceConsumer(host, settingsContext, (settings, signal) => {
      settings.on('change', this.settingChanged, { signal });
    });
  }

  hostConnected() {
    void getSettingByName('followTrack').then(followTrack => {
      this.enabled = !!followTrack;
      if (!this.enabled) return;
      const track = this.playback.value?.currentTrack;
      void this.follow(track, { opening: true });
    });
  }

  private settingChanged = ({ setting, value }: SettingChange) => {
    if (setting !== 'followTrack') return;
    this.enabled = !!value;
    if (!this.enabled) return;
    this.followedId = undefined;
    void this.follow(this.playback.value?.currentTrack);
  };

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
    if (!isShown && opening && this.options.linked()) return;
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
