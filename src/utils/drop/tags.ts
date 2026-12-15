import type {
  HashRequest,
  HashResponse,
  TagsRequest,
  TagsResponse,
} from '../../workers/tags.worker';
import type { FileTags } from './tag-fields';

let worker: Worker | undefined;
let nextId = 0;
const waiting = new Map<
  number,
  {
    resolve: (answer: never) => void;
    reject: (error: Error) => void;
    progress?: (read: number) => void;
  }
>();

const tagsWorker = () => {
  if (worker) return worker;
  worker = new Worker(
    new URL('../../workers/tags.worker.ts', import.meta.url),
    {
      type: 'module',
      name: 'tags',
    },
  );
  worker.addEventListener(
    'message',
    (event: MessageEvent<TagsResponse | HashResponse>) => {
      const answer = event.data;
      const request = waiting.get(answer.id);
      if (!request) return;
      if ('read' in answer && answer.read !== undefined) {
        request.progress?.(answer.read);
        return;
      }
      waiting.delete(answer.id);
      if ('error' in answer) request.reject(new Error(answer.error));
      else if ('tags' in answer) request.resolve(answer.tags as never);
      else request.resolve(answer.sha256 as never);
    },
  );
  worker.addEventListener('error', event => {
    for (const request of waiting.values()) {
      request.reject(new Error(event.message || 'The tag reader failed'));
    }
    waiting.clear();
    worker?.terminate();
    worker = undefined;
  });
  return worker;
};

/** Reads a dropped file's tags, in a Worker so the page never waits. */
export const readTags = (file: Blob, name: string): Promise<FileTags> =>
  new Promise((resolve, reject) => {
    const id = ++nextId;
    waiting.set(id, { resolve: resolve as (answer: never) => void, reject });
    tagsWorker().postMessage({ id, file, name } satisfies TagsRequest);
  });

/**
 * The SHA-256 of a file, in hex, in the same Worker. `progress` gets the
 * bytes read so far.
 */
export const hashFile = (
  file: Blob,
  progress?: (read: number) => void,
): Promise<string> =>
  new Promise((resolve, reject) => {
    const id = ++nextId;
    waiting.set(id, {
      resolve: resolve as (answer: never) => void,
      reject,
      progress,
    });
    tagsWorker().postMessage({ id, hash: file } satisfies HashRequest);
  });
