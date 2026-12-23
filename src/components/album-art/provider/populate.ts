/** What art is looked up by: an artist, or an album and its artist. */
export type ArtId = Record<string, string>;

/**
 * A place to find art: asked with the whole id, or with one of its values,
 * such as the MusicBrainz ID. It resolves with the image's address.
 */
export type ArtProvider<Id extends ArtId> =
  | { provider: (id: Id) => Promise<unknown>; key?: undefined }
  | { provider: (value: string) => Promise<unknown>; key: keyof Id & string };

// a union of functions does not narrow with its key: each call says which
const ask = <Id extends ArtId>(entry: ArtProvider<Id>, id: Id) =>
  entry.key === undefined
    ? (entry.provider as (id: Id) => Promise<unknown>)(id)
    : (entry.provider as (value: string) => Promise<unknown>)(
        id[entry.key] ?? '',
      );

const populate = <Id extends ArtId>(id: Id, config: ArtProvider<Id>[]) =>
  config.map(async entry => {
    const url = await ask(entry, id);
    if (typeof url !== 'string' || !url.trim()) {
      throw new Error('Provider returned no image');
    }
    return url;
  });

/**
 * Finds art with the first provider of the list on its own, and only when it
 * has none, with the others at once, taking the first image any of them
 * returns. The fallback providers are asked, at once too, only when all of
 * those have none. Rejects with an AggregateError when none has an image.
 */
const findArt = async <Id extends ArtId>(
  id: Id,
  config: ArtProvider<Id>[],
  fallback: ArtProvider<Id>[] = [],
): Promise<string> => {
  if (fallback.length) {
    try {
      return await findArt(id, config);
    } catch {
      return await Promise.any(populate(id, fallback));
    }
  }
  const [first, ...rest] = config;
  try {
    return await populate(id, [first])[0];
  } catch (error) {
    if (!rest.length) {
      throw new AggregateError([error], 'No provider has art', {
        cause: error,
      });
    }
    return await Promise.any(populate(id, rest));
  }
};

export { findArt, populate };
