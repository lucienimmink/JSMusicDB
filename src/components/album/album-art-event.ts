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
