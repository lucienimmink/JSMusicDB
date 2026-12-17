import { uploadService } from '../../services/upload-service';
import type { Album, Track } from '../musicdb';
import { ToastEvent } from '../toast/toast-event';

/** What to calculate ReplayGain for: a whole album, or one track. */
export type ReplayGainTarget = { album: Album } | { track: Track };

/** Dispatched on the origin once a calculation ends, applied or not. */
export class ReplayGainEvent extends Event {
  static readonly eventName = 'replaygain';
  constructor() {
    super(ReplayGainEvent.eventName, { bubbles: true, composed: true });
  }
}

/**
 * Calculates ReplayGain for an album or a track, asks before it is applied
 * and saved, then applies it and saves it on the server. A toast follows
 * it from `origin`; the header's progress ring shows how far it is.
 */
export const calculateReplayGain = (
  origin: EventTarget,
  target: ReplayGainTarget,
) => {
  const name = 'album' in target ? target.album.name : target.track.title;
  if (uploadService.progress) {
    origin.dispatchEvent(
      new ToastEvent('Wait for the running upload to finish first'),
    );
    return;
  }
  const pending = (async () => {
    const replayGain = await import('../../utils/replaygain/collection');
    const result =
      'album' in target
        ? await replayGain.measureTracks(target.album.tracks, 'album')
        : await replayGain.measureTracks([target.track], 'track');
    const { confirmAction } = await import('../dialog/alert-dialog');
    const confirmed = await confirmAction({
      ...replayGain.describeResult(result),
      suggested: true,
    });
    if (!confirmed) return `ReplayGain for ${name} was not applied`;
    replayGain.applyResult(result);
    try {
      await replayGain.saveResult(result);
    } catch (error) {
      console.error('Unable to save ReplayGain:', error);
      const reason = error instanceof Error ? error.message : String(error);
      if (error instanceof replayGain.NothingWritten) {
        return `ReplayGain for ${name} is applied, but the server wrote none: ${reason}`;
      }
      return `ReplayGain for ${name} is applied, but could not be saved on the server: ${reason}`;
    }
    return `ReplayGain for ${name} is applied and saved`;
  })();
  pending
    .catch(error => console.error('Unable to calculate ReplayGain:', error))
    .finally(() => origin.dispatchEvent(new ReplayGainEvent()));
  origin.dispatchEvent(
    new ToastEvent(`Calculating ReplayGain for ${name}…`, {
      pending,
      failure: `Could not calculate ReplayGain for ${name}`,
    }),
  );
};

declare global {
  interface HTMLElementEventMap {
    [ReplayGainEvent.eventName]: ReplayGainEvent;
  }
}
