/// <reference lib="webworker" />
import { parseBlob } from 'music-metadata';
import { toFileTags } from '../utils/drop/tag-fields';

/**
 * Reads the tags of dropped files off the page's thread. music-metadata
 * reads slices of the Blob, so a file is never read whole.
 */
export interface TagsRequest {
  id: number;
  file: Blob;
  name: string;
}
export type TagsResponse =
  | { id: number; tags: ReturnType<typeof toFileTags> }
  | { id: number; error: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.addEventListener('message', async (event: MessageEvent<TagsRequest>) => {
  const { id, file, name } = event.data;
  try {
    const metadata = await parseBlob(file, { duration: true });
    const tags = toFileTags(metadata, name);
    const transfer = tags.picture ? [tags.picture.data.buffer] : [];
    scope.postMessage({ id, tags } satisfies TagsResponse, transfer);
  } catch (error) {
    scope.postMessage({
      id,
      error: error instanceof Error ? error.message : String(error),
    } satisfies TagsResponse);
  }
});
