import { TypedEventTarget } from './typed-event-target';

export interface SessionEvents {
  'server-reset': Record<string, never>;
  'lastfm-reset': Record<string, never>;
  'listenbrainz-reset': Record<string, never>;
}

export class SessionService extends TypedEventTarget<SessionEvents> {
  serverReset() {
    this.emit('server-reset', {});
  }
  lastFmReset() {
    this.emit('lastfm-reset', {});
  }
  listenBrainzReset() {
    this.emit('listenbrainz-reset', {});
  }
}

export const sessionService = new SessionService();
