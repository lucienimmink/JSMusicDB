import type { Track } from '../musicdb';

export class OpenTrackInfoEvent extends Event {
  static readonly eventName = 'open-track-info';
  constructor(readonly track: Track) {
    super(OpenTrackInfoEvent.eventName, { bubbles: true, composed: true });
  }
}

declare global {
  interface HTMLElementEventMap {
    [OpenTrackInfoEvent.eventName]: OpenTrackInfoEvent;
  }
}
