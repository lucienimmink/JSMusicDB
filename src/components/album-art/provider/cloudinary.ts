export const isEmptyCloudinaryUrl = (url: string, cloudinaryBase: string) => {
  if (url === cloudinaryBase || url === `${cloudinaryBase}/`) return true;
  if (!url.startsWith(`${cloudinaryBase},`)) return false;
  const sourceStart = url.indexOf('/', cloudinaryBase.length);
  return sourceStart === -1 || !url.slice(sourceStart + 1).trim();
};

export const cloudinaryImageUrl = (
  imageUrl: string,
  cloudinaryBase: string,
  dimension: number,
  isAlbum: boolean,
) => {
  if (!imageUrl?.trim() || isEmptyCloudinaryUrl(imageUrl, cloudinaryBase)) {
    return '';
  }
  if (imageUrl.startsWith(`${cloudinaryBase},`)) {
    return imageUrl
      .replace(/w_\d+/g, `w_${dimension}`)
      .replace(/h_\d+/g, `h_${dimension}`);
  }

  const transformations = isAlbum
    ? `w_${dimension},h_${dimension},c_fill`
    : `w_${dimension},h_${dimension},c_thumb,g_faces`;
  return `${cloudinaryBase},${transformations}/${imageUrl}`;
};
