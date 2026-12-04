/**
 * The album page's hero art loaded; the app uses it for the accent colour.
 * `art` is null when the album has no art of its own (the default art).
 */
export class AlbumArtEvent extends Event {
  static readonly eventName = 'album-art';
  constructor(readonly art: string | null) {
    super(AlbumArtEvent.eventName, { bubbles: true, composed: true });
  }
}

declare global {
  interface HTMLElementEventMap {
    [AlbumArtEvent.eventName]: AlbumArtEvent;
  }
}
