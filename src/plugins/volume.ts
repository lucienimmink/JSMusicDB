import { volumeService } from '../services/volume-service';
import type { PluginVolume } from './api.js';
import { emit, onTarget } from './host-events.js';

/** host.volume for one plugin. */
export function createVolume(signal: AbortSignal): PluginVolume {
  volumeService.follow();
  const events = new EventTarget();
  volumeService.on('change', state => emit(events, 'change', state), {
    signal,
  });
  let used = false;
  signal.addEventListener('abort', () => used && volumeService.release(), {
    once: true,
  });
  const change = async (run: () => Promise<void>) => {
    if (signal.aborted) throw new Error('The plugin has stopped');
    used = true;
    await run();
  };
  return {
    get available() {
      return volumeService.state.available;
    },
    get canMute() {
      return volumeService.state.canMute;
    },
    get level() {
      return volumeService.state.level;
    },
    get muted() {
      return volumeService.state.muted;
    },
    setLevel: level => change(() => volumeService.setLevel(level)),
    setMuted: muted => change(() => volumeService.setMuted(muted === true)),
    on: onTarget(() => events, signal),
  };
}
