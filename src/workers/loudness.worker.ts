/// <reference lib="webworker" />
import { measure, type Measurement } from '../utils/drop/loudness';

/** Measures decoded audio off the page's thread: the channels are moved in. */
export interface LoudnessRequest {
  id: number;
  channels: Float32Array[];
  rate: number;
}
export type LoudnessResponse =
  { id: number; measurement: Measurement } | { id: number; error: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.addEventListener('message', (event: MessageEvent<LoudnessRequest>) => {
  const { id, channels, rate } = event.data;
  try {
    const measurement = measure(channels, rate);
    scope.postMessage({ id, measurement } satisfies LoudnessResponse, [
      measurement.blocks.buffer,
    ]);
  } catch (error) {
    scope.postMessage({
      id,
      error: error instanceof Error ? error.message : String(error),
    } satisfies LoudnessResponse);
  }
});
