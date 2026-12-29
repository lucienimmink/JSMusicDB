import { isSameListen, type RecentTrack } from '../../utils/recently-played';

/** The track that is playing or paused, which has the row at the top. */
export interface NowRow<T> {
  track: T;
  /** Whether this listen is of the track as it plays now. */
  isListen: (listen: RecentTrack) => boolean;
}

export interface RecentRow<T> {
  /** The same for as long as it is about the same listen. */
  id: number;
  /** Set for the track that plays now. */
  now?: T;
  /** Set for a listen. */
  listen?: RecentTrack;
  /** On its way out: it closes, and still shows what it had. */
  leaving: boolean;
}

interface KeptRow<T> extends RecentRow<T> {
  /** For the row of what played: whether a listen is of that. */
  isListen?: (listen: RecentTrack) => boolean;
  leftAt?: number;
}

/** How long a row that left is kept: longer than any skin takes to close it. */
const KEEP = 1000;

/**
 * Gives every row of Recently listened an id, so that a change opens or closes
 * only the rows it is about; the others stay the elements they were. What was
 * playing keeps its row once it is a listen. CSS does the moving (home.ts), so
 * a row that left stays for a moment, marked as leaving.
 */
export class RecentRows<T> {
  private rows: KeptRow<T>[] = [];
  private nextId = 0;

  update(
    now: NowRow<T> | undefined,
    listens: RecentTrack[],
    time = Date.now(),
  ): RecentRow<T>[] {
    const before = this.rows.filter(
      ({ leftAt }) => leftAt === undefined || time - leftAt < KEEP,
    );
    const free = new Set(before);
    const take = (test: (row: KeptRow<T>, index: number) => boolean) => {
      const row = before.find(
        (row, index) => free.has(row) && test(row, index),
      );
      if (row) free.delete(row);
      return row?.id ?? this.nextId++;
    };
    const rows: KeptRow<T>[] = [];
    if (now) {
      const top = before.find(({ leaving }) => !leaving);
      const { track, isListen } = now;
      rows.push({
        // its own row; or that of its listen, when it is at the top already
        id: take(
          row =>
            row.now === track ||
            (row === top && !!row.listen && isListen(row.listen)),
        ),
        now: track,
        isListen,
        leaving: false,
      });
    }
    // the first list takes the place of the placeholders, row by row
    const loaded = before.length > 0 && before.every(row => row.listen?.dummy);
    listens.forEach((listen, position) => {
      const id = take((row, index) =>
        loaded || listen.dummy
          ? index === position && !!row.listen?.dummy
          : row.listen
            ? !row.listen.dummy && isSameListen(row.listen, listen)
            : !!row.isListen?.(listen),
      );
      rows.push({ id, listen, leaving: false });
    });
    // what left stays below the row it was below
    before.forEach((row, index) => {
      if (!free.has(row) || row.listen?.dummy) return;
      const above = before[index - 1];
      const at = above ? rows.findIndex(({ id }) => id === above.id) : -1;
      rows.splice(at + 1, 0, {
        ...row,
        leaving: true,
        leftAt: row.leftAt ?? time,
      });
    });
    this.rows = rows;
    return rows;
  }
}
