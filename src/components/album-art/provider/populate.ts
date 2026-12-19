type Id = { [x: string]: any; mbid?: any; artist?: any; album?: any };
type Provider = { provider: any; key?: any };

const populate = (id: Id, config: Provider[]) => {
  return config.map(async ({ provider, key }) => {
    const url = await (key ? provider(id[key]) : provider(id));
    if (typeof url !== 'string' || !url.trim()) {
      throw new Error('Provider returned no image');
    }
    return url;
  });
};

/**
 * Finds art with the first provider of the list on its own, and only when it
 * has none, with the others at once, taking the first image any of them
 * returns. The fallback providers are asked, at once too, only when all of
 * those have none. Rejects with an AggregateError when none has an image.
 */
const findArt = async (
  id: Id,
  config: Provider[],
  fallback: Provider[] = [],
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
