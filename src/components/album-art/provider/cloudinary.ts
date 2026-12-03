export const cloudinaryImageUrl = (
  imageUrl: string,
  cloudinaryBase: string,
  dimension: number,
  isAlbum: boolean,
) => {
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
