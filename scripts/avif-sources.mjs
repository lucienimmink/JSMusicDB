import { basename } from 'node:path';

/** The AVIF copies `pnpm site:images` made of the WebP files in a srcset. */
const avif = (srcset, images) =>
  srcset.replace(
    /[^\s,"]+\.webp/g,
    path => `${images}${basename(path, '.webp')}.avif`,
  );

const attribute = (tag, name) =>
  tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];

/** An AVIF <source> for an <img> or <source> with WebP. */
const source = (tag, images) => {
  const media = attribute(tag, 'media');
  const sizes = attribute(tag, 'sizes');
  const srcset = attribute(tag, 'srcset') ?? attribute(tag, 'src');
  return (
    '<source type="image/avif"' +
    (media ? ` media="${media}"` : '') +
    ` srcset="${avif(srcset, images)}"` +
    (sizes ? ` sizes="${sizes}"` : '') +
    ' />'
  );
};

/**
 * Offers every WebP screenshot in the page as AVIF first, so site-src/index.html
 * only has to name the WebP. Browsers without AVIF take the WebP. `images` is
 * where the copies are, as seen from the page.
 */
export const avifSources = (html, images = './images/') =>
  html
    // an image on its own gets a <picture>, which takes over its class
    .replace(
      /<picture\b[\s\S]*?<\/picture>|<img\b[^>]*\.webp"[^>]*>/g,
      match => {
        if (match.startsWith('<picture')) return match;
        const name = attribute(match, 'class');
        const image = name ? match.replace(` class="${name}"`, '') : match;
        return `<picture${name ? ` class="${name}"` : ''}>${image}</picture>`;
      },
    )
    .replace(/<picture\b[\s\S]*?<\/picture>/g, picture =>
      picture.replace(
        /<(?:source|img)\b[^>]*\.webp[^>]*>/g,
        tag => source(tag, images) + tag,
      ),
    )
    // a preload with a type is skipped by browsers that can't show it
    .replace(/<link\b[^>]*\.webp[^>]*>/g, tag =>
      avif(tag, images).replace('as="image"', 'as="image" type="image/avif"'),
    );
