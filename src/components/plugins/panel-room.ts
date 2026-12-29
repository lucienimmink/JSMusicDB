import { get, set } from 'idb-keyval';

const KEY = 'plugin-home-panels';

/**
 * How high each plugin's home panel was when this device last showed it.
 * Plugins load after the page: with this the home page keeps a panel's room
 * free until it is there, so what is below it does not move. The app reads it
 * as it starts, as it has to be known at the first render.
 */
export class PanelRoom {
  private heights: Record<string, number> = {};

  async read() {
    try {
      this.heights = (await get<Record<string, number>>(KEY)) ?? {};
    } catch {
      // without it, a panel only pushes the rest down when it appears
    }
  }

  /** The panels with room kept, as `{plugin}/{panel}`. */
  get keys() {
    return Object.keys(this.heights);
  }

  get(key: string): number | undefined {
    return this.heights[key];
  }

  /** Remembers a panel's height; 0 forgets it. */
  set(key: string, height: number) {
    if ((this.heights[key] ?? 0) === height) return;
    if (height > 0) this.heights[key] = height;
    else delete this.heights[key];
    void this.write();
  }

  private async write() {
    try {
      await set(KEY, this.heights);
    } catch {
      // storage is full or blocked: kept until the app reloads
    }
  }
}

export const panelRoom = new PanelRoom();
