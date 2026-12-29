import type { ArtRequestOptions } from '../art-requests';

/** What art is looked up by: an artist, or an album and its artist. */
export type ArtId = Record<string, string>;

/**
 * A place to find art: asked with the whole id, or with one of its values,
 * such as the MusicBrainz ID. It resolves with the image's address.
 */
export type ArtProvider<Id extends ArtId> =
  | {
      provider: (id: Id, options?: ArtRequestOptions) => Promise<unknown>;
      key?: undefined;
    }
  | {
      provider: (
        value: string,
        options?: ArtRequestOptions,
      ) => Promise<unknown>;
      key: keyof Id & string;
    };

// a union of functions does not narrow with its key: each call says which
const ask = <Id extends ArtId>(
  entry: ArtProvider<Id>,
  id: Id,
  options?: ArtRequestOptions,
) =>
  entry.key === undefined
    ? (
        entry.provider as (
          id: Id,
          options?: ArtRequestOptions,
        ) => Promise<unknown>
      )(id, options)
    : (
        entry.provider as (
          value: string,
          options?: ArtRequestOptions,
        ) => Promise<unknown>
      )(id[entry.key] ?? '', options);

const populate = <Id extends ArtId>(
  id: Id,
  config: ArtProvider<Id>[],
  options?: ArtRequestOptions,
) =>
  config.map(async entry => {
    const url = await ask(entry, id, options);
    if (typeof url !== 'string' || !url.trim()) {
      throw new Error('Provider returned no image');
    }
    if (url === options?.avoid) throw new Error('This image does not load');
    return url;
  });

/** The first image of these providers; the others are then no longer asked. */
const firstOf = async <Id extends ArtId>(
  id: Id,
  config: ArtProvider<Id>[],
  options: ArtRequestOptions,
) => {
  const found = new AbortController();
  const signal = options.signal
    ? AbortSignal.any([options.signal, found.signal])
    : found.signal;
  try {
    return await Promise.any(populate(id, config, { ...options, signal }));
  } finally {
    found.abort();
  }
};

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
  options: ArtRequestOptions = {},
): Promise<string> => {
  if (fallback.length) {
    try {
      return await findArt(id, config, [], options);
    } catch {
      options.signal?.throwIfAborted();
      return await firstOf(id, fallback, options);
    }
  }
  const [first, ...rest] = config;
  try {
    return await populate(id, [first], options)[0];
  } catch (error) {
    options.signal?.throwIfAborted();
    if (!rest.length) {
      throw new AggregateError([error], 'No provider has art', {
        cause: error,
      });
    }
    return await firstOf(id, rest, options);
  }
};

export { findArt, populate };
