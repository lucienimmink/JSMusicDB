import type { TagsRequest, TagsResponse } from '../../workers/tags.worker';
import type { FileTags } from './tag-fields';

let worker: Worker | undefined;
let nextId = 0;
const waiting = new Map<
  number,
  { resolve: (tags: FileTags) => void; reject: (error: Error) => void }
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
  worker.addEventListener('message', (event: MessageEvent<TagsResponse>) => {
    const answer = event.data;
    const request = waiting.get(answer.id);
    if (!request) return;
    waiting.delete(answer.id);
    if ('error' in answer) request.reject(new Error(answer.error));
    else request.resolve(answer.tags);
  });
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
    waiting.set(id, { resolve, reject });
    tagsWorker().postMessage({ id, file, name } satisfies TagsRequest);
  });
