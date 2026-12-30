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
 * The size of art in a grid, in pixels: on a phone, and on a computer unless
 * its screen is large and sharp. The size to have ready.
 */
const BASE_SIZE = 400;

/**
 * The only sizes art is asked for in. Cloudinary makes each size of each image
 * anew, and counts it: lists, windows and screens that differ a little share
 * these. Two for lists and bars, the one of the grids, and those of large art.
 */
const SIZES = [100, 200, BASE_SIZE, 600, 800, 1200, 1600];

/**
 * The pixels to ask for, for art of this size on the page: up to twice as
 * many on a sharp screen. More than that is hardly visible in a photo, and
 * a phone with three pixels per point would download over twice the data.
 */
const pixels = (dimension: number) => {
  const wanted = Math.round(
    dimension * Math.min(2, Math.max(1, globalThis.devicePixelRatio || 1)),
  );
  return SIZES.find(size => size >= wanted) ?? SIZES[SIZES.length - 1];
};

/** lfill: fills the square, but never enlarges a small cover. */
const sizedUrl = (
  imageUrl: string,
  cloudinaryBase: string,
  size: number,
  isAlbum: boolean,
) => {
  const crop = isAlbum ? 'c_lfill' : 'c_thumb,g_faces';
  return `${cloudinaryBase},w_${size},h_${size},${crop}/${imageUrl}`;
};

/** The art as the grids show it. */
export const baseImageUrl = (imageUrl: string, isAlbum: boolean) =>
  sizedUrl(imageUrl, CLOUDINARY, BASE_SIZE, isAlbum);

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

  return sizedUrl(imageUrl, cloudinaryBase, size, isAlbum);
};
