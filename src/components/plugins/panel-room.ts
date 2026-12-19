const KEY = 'plugin-home-panels';

/**
 * How high each plugin's home panel was when this device last showed it.
 * Plugins load after the page: with this the home page keeps a panel's room
 * free until it is there, so what is below it does not move. In localStorage,
 * as it has to be known at the first render.
 */
export class PanelRoom {
  private heights: Record<string, number>;

  constructor() {
    this.heights = {};
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
      for (const [key, height] of Object.entries(stored ?? {})) {
        if (typeof height === 'number' && height > 0) {
          this.heights[key] = height;
        }
      }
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
    try {
      localStorage.setItem(KEY, JSON.stringify(this.heights));
    } catch {
      // storage is full or blocked: kept until the app reloads
    }
  }
}
