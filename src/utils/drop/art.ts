import type { Track } from '../../components/musicdb';
import { isLocalTrack, type LocalArt } from '../../components/musicdb/local';

/** The object URLs made for dropped art, until the drop is replaced. */
const urls = new Map<LocalArt, string>();

/**
 * The art that came with a dropped track, in its folder or its tags, as an
 * object URL; undefined when it has none, or its file is not read yet.
 */
export const localArtUrl = (track: Track | null | undefined) => {
  if (!isLocalTrack(track)) return undefined;
  const art = track.local.art;
  if (!art?.file) return undefined;
  let url = urls.get(art);
  if (!url) {
    url = URL.createObjectURL(art.file);
    urls.set(art, url);
  }
  return url;
};

/** Frees the art of a drop that was replaced. */
export const revokeLocalArt = () => {
  for (const url of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
};

/** A picture from the tags, as art. */
export const embeddedArt = (picture: {
  data: Uint8Array;
  format: string;
}): LocalArt => ({
  file: new Blob([picture.data as Uint8Array<ArrayBuffer>], {
    type: picture.format,
  }),
  embedded: true,
});
