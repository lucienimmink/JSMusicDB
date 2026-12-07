const populate = (
  id: { [x: string]: any; mbid?: any; artist?: any; album?: any },
  config: any[],
) => {
  return config.map(async (p: { provider: any; key: any }) => {
    const { provider, key } = p;
    const url = await (key ? provider(id[key]) : provider(id));
    if (typeof url !== 'string' || !url.trim()) {
      throw new Error('Provider returned no image');
    }
    return url;
  });
};

export { populate };
