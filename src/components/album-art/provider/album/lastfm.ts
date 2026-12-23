import { getMetaInfo } from './../metainfo';

const fetchArt = async ({
  artist,
  album,
}: {
  artist: string;
  album: string;
}) => {
  const json = await getMetaInfo({ artist, album });
  const url = json.album?.image?.at(-1)?.['#text'];
  if (!url) throw new Error('Last.fm has no image for this album');
  return url;
};

export { fetchArt };
