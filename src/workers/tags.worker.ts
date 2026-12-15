/// <reference lib="webworker" />
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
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

/** The SHA-256 of a whole file, for an upload: read in parts, never whole. */
export interface HashRequest {
  id: number;
  hash: Blob;
}
export type HashResponse =
  | { id: number; sha256: string; read?: undefined }
  | { id: number; read: number; sha256?: undefined }
  | { id: number; error: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;

/** Reports how far it is, about every 16 MiB. */
const PROGRESS_EVERY = 16 * 1024 * 1024;

const hash = async (id: number, file: Blob) => {
  const digest = sha256.create();
  const reader = file.stream().getReader();
  let read = 0;
  let reported = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    digest.update(value);
    read += value.length;
    if (read - reported >= PROGRESS_EVERY) {
      reported = read;
      scope.postMessage({ id, read } satisfies HashResponse);
    }
  }
  return bytesToHex(digest.digest());
};

scope.addEventListener(
  'message',
  async (event: MessageEvent<TagsRequest | HashRequest>) => {
    if ('hash' in event.data) {
      const { id } = event.data;
      try {
        const sha = await hash(id, event.data.hash);
        scope.postMessage({ id, sha256: sha } satisfies HashResponse);
      } catch (error) {
        scope.postMessage({
          id,
          error: error instanceof Error ? error.message : String(error),
        } satisfies HashResponse);
      }
      return;
    }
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
  },
);
