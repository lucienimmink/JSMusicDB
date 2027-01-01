import { localArtUrl } from '../../utils/drop/art';
import { fullArt } from '../album-art/server-art';
import type { Track } from '../musicdb';

export interface MediaSessionActions {
  togglePlayPause(): void;
  stop(): void;
  previous(): void;
  next(): void;
  /** To a place in the track, in seconds. */
  seek(seconds: number): void;
}

/** The system's media keys and controls act on the player. */
export const handleMediaSession = (actions: MediaSessionActions) => {
  const { mediaSession } = navigator;
  mediaSession.setActionHandler('play', () => actions.togglePlayPause());
  mediaSession.setActionHandler('pause', () => actions.togglePlayPause());
  mediaSession.setActionHandler('stop', () => actions.stop());
  mediaSession.setActionHandler('previoustrack', () => actions.previous());
  mediaSession.setActionHandler('nexttrack', () => actions.next());
  // dragging the bar on a lock screen, or in the system's media controls
  mediaSession.setActionHandler('seekto', ({ seekTime }) => {
    if (seekTime !== undefined) actions.seek(seekTime);
  });
};

/**
 * What the system shows of the playing track, art or not. The art is the
 * image the Cloudinary URL fetches, or the server's own: full size, not the player's thumbnail.
 * Art that came with a dropped file is its own object URL.
 */
export const mediaMetadata = (track: Track, shown: string) => {
  const art = fullArt(shown);
  const original = art.lastIndexOf('https://');
  const local = localArtUrl(track);
  return new MediaMetadata({
    title: track.title,
    artist: track.credit,
    album: track.album?.name ?? '',
    artwork: local
      ? [{ src: local }]
      : original === -1
        ? []
        : [{ src: art.slice(original) }],
  });
};

/** Where the system shows the track is, in seconds. */
export const showPosition = (position: number, duration: number) => {
  navigator.mediaSession.setPositionState({
    duration,
    position: Math.min(position, duration),
  });
};
