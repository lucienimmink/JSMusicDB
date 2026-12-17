import type {
  PluginScrobble,
  ScrobbleHolder,
  ScrobbleService,
} from '../../plugins/api.js';

/**
 * The plugin that holds scrobbles back, such as to send them later: one at
 * a time, until its signal aborts when it stops.
 */
export class ScrobbleHold {
  private current:
    { id: string; signal: AbortSignal; holder: ScrobbleHolder } | undefined;

  constructor(
    /** A plugin's name, for the error when another holds already. */
    private readonly nameOf: (id: string) => string | undefined,
  ) {}

  /** A plugin holds scrobbles back until it stops. */
  set(id: string, signal: AbortSignal, holder: ScrobbleHolder) {
    const current = this.current;
    if (current && !current.signal.aborted && current.id !== id) {
      const name = this.nameOf(current.id) ?? current.id;
      throw new Error(`${name} holds scrobbles back already`);
    }
    this.current = { id, signal, holder };
  }

  private get holder() {
    const current = this.current;
    if (!current || current.signal.aborted) return undefined;
    return current.holder;
  }

  /**
   * The services, of those given, that the plugin holds this scrobble back
   * from. A plugin that throws holds nothing back.
   */
  services(
    scrobble: PluginScrobble,
    linked: ScrobbleService[],
  ): ScrobbleService[] {
    const holder = this.holder;
    if (!holder || !linked.length) return [];
    try {
      const asked = holder.services(structuredClone(scrobble));
      return Array.isArray(asked)
        ? linked.filter(service => asked.includes(service))
        : [];
    } catch (error) {
      console.error('Holding back a scrobble failed:', error);
      return [];
    }
  }

  /** Hands a held-back scrobble to the plugin; rejects when it cannot. */
  async hold(scrobble: PluginScrobble, services: ScrobbleService[]) {
    const holder = this.holder;
    if (!holder) throw new Error('No plugin holds scrobbles back');
    await holder.hold(structuredClone(scrobble), [...services]);
  }
}
