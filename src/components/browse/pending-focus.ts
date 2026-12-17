import type { ReactiveControllerHost } from 'lit';
import type { Column } from './browse-model';

/** The selection the browser shows, as the router gives it. */
export interface Selection {
  artist: string;
  album: string;
}

/** A selection on its way from the router: the artist or album key. */
export interface AwaitedSelection {
  property: keyof Selection;
  value: string;
}

/**
 * Which column to focus after the next render, or once the selection it
 * waits for has come back from the router: before that the column still
 * shows the previous artist's albums or album's tracks.
 *
 * It waits only for the selection asked for. When the router goes elsewhere
 * (Back, the playing track), or the user goes on to something else, it is
 * dropped: else it would take the focus away from them later.
 */
export class PendingFocus {
  private pending?: { column: Column; waitFor?: AwaitedSelection };

  constructor(private readonly host: ReactiveControllerHost) {}

  request(column: Column, waitFor?: AwaitedSelection) {
    this.pending = { column, waitFor };
    this.host.requestUpdate();
  }

  cancel() {
    this.pending = undefined;
  }

  /**
   * The column to focus now, if any: call after each render, with the
   * selection shown and which of its parts this render changed.
   */
  take(
    selection: Selection,
    changed: (property: keyof Selection) => boolean,
  ): Column | undefined {
    const pending = this.pending;
    if (!pending) return undefined;
    const { waitFor } = pending;
    if (waitFor && selection[waitFor.property] !== waitFor.value) {
      if (changed(waitFor.property)) this.pending = undefined;
      return undefined;
    }
    this.pending = undefined;
    return pending.column;
  }
}
