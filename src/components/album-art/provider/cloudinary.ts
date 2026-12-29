/** Where the art shows from: Cloudinary gets it, and makes it to size. */
export const CLOUDINARY =
  'https://res.cloudinary.com/jsmusicdb-com/image/fetch/f_auto,q_auto';

export const isEmptyCloudinaryUrl = (url: string, cloudinaryBase: string) => {
  if (url === cloudinaryBase || url === `${cloudinaryBase}/`) return true;
  if (!url.startsWith(`${cloudinaryBase},`)) return false;
  const sourceStart = url.indexOf('/', cloudinaryBase.length);
  return sourceStart === -1 || !url.slice(sourceStart + 1).trim();
};

/**
 * The pixels to ask for, for art of this size on the page: up to twice as
 * many on a sharp screen. More than that is hardly visible in a photo, and
 * a phone with three pixels per point would download over twice the data.
 */
const pixels = (dimension: number) =>
  Math.round(
    dimension * Math.min(2, Math.max(1, globalThis.devicePixelRatio || 1)),
  );

/** `dimension` is the size on the page, in CSS pixels. */
export const cloudinaryImageUrl = (
  imageUrl: string,
  cloudinaryBase: string,
  dimension: number,
  isAlbum: boolean,
) => {
  if (!imageUrl?.trim() || isEmptyCloudinaryUrl(imageUrl, cloudinaryBase)) {
    return '';
  }
  const size = pixels(dimension);
  if (imageUrl.startsWith(`${cloudinaryBase},`)) {
    // the first match of each is the transformation, not the image's own URL
    return imageUrl
      .replace(/w_\d+/, `w_${size}`)
      .replace(/h_\d+/, `h_${size}`)
      .replace(',c_fill/', ',c_lfill/');
  }

  // lfill: fills the square, but never enlarges a small cover
  const transformations = isAlbum
    ? `w_${size},h_${size},c_lfill`
    : `w_${size},h_${size},c_thumb,g_faces`;
  return `${cloudinaryBase},${transformations}/${imageUrl}`;
};
