import { isNewer } from '../plugins/semver';

/** What a plugin zip says about itself. */
export interface PluginZip {
  file: File;
  id: string;
  name: string;
  version: string;
}

const END = 0x06054b50;
const ENTRY = 0x02014b50;
/** The end record, and the longest comment that can follow it. */
const END_SIZE = 22;
const MAX_COMMENT = 0xffff;

const view = async (blob: Blob) => new DataView(await blob.arrayBuffer());

/**
 * The text of one file in a zip, or undefined when it is not in there. Only
 * the list at the end and that one file are read, so a folder may have large
 * zips that have nothing to do with plugins.
 */
const readEntry = async (zip: Blob, name: string) => {
  const tail = await view(
    zip.slice(Math.max(0, zip.size - END_SIZE - MAX_COMMENT)),
  );
  let end = tail.byteLength - END_SIZE;
  while (end >= 0 && tail.getUint32(end, true) !== END) end--;
  if (end < 0) return undefined;

  const size = tail.getUint32(end + 12, true);
  const start = tail.getUint32(end + 16, true);
  const list = await view(zip.slice(start, start + size));
  let at = 0;
  while (at + 46 <= list.byteLength && list.getUint32(at, true) === ENTRY) {
    const nameLength = list.getUint16(at + 28, true);
    const entryName = new TextDecoder().decode(
      new Uint8Array(list.buffer, at + 46, nameLength),
    );
    if (entryName === name) {
      const method = list.getUint16(at + 10, true);
      const packed = list.getUint32(at + 20, true);
      const offset = list.getUint32(at + 42, true);
      // the name and extra field before the data can differ from the list's
      const header = await view(zip.slice(offset, offset + 30));
      const from =
        offset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
      const data = zip.slice(from, from + packed);
      if (method === 0) return data.text();
      if (method !== 8) return undefined;
      return new Response(
        data.stream().pipeThrough(new DecompressionStream('deflate-raw')),
      ).text();
    }
    at +=
      46 +
      nameLength +
      list.getUint16(at + 30, true) +
      list.getUint16(at + 32, true);
  }
  return undefined;
};

/** Reads a plugin zip's manifest; undefined for any other file. */
export const readPluginZip = async (
  file: File,
): Promise<PluginZip | undefined> => {
  try {
    const text = await readEntry(file, 'plugin.json');
    if (!text) return undefined;
    const { id, name, version } = JSON.parse(text);
    if (typeof id !== 'string' || typeof version !== 'string') return undefined;
    return { file, id, name: typeof name === 'string' ? name : id, version };
  } catch {
    return undefined;
  }
};

/** The plugins among `files`: of each one the newest version. */
export const newestPlugins = async (
  files: Iterable<File>,
): Promise<PluginZip[]> => {
  const newest = new Map<string, PluginZip>();
  for (const file of files) {
    if (!/\.zip$/i.test(file.name)) continue;
    const plugin = await readPluginZip(file);
    if (!plugin) continue;
    const other = newest.get(plugin.id);
    if (!other || isNewer(plugin.version, other.version)) {
      newest.set(plugin.id, plugin);
    }
  }
  return [...newest.values()].sort((a, b) => a.name.localeCompare(b.name));
};
