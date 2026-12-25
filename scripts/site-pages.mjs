// The website's pages, for scripts/build-site.mjs and scripts/site-images.mjs.
//
// site-src/index.html is the home page, and complete: it opens in a browser as
// it is. A guide, such as site-src/install/index.html, only has what is its
// own, and takes the rest from the home page where a <!-- shared:… --> comment
// says so: the theme and icons (head), the header bar (top) and the footer.

/** The folders of the guides, in the order of the sitemap and the footer. */
export const GUIDES = [
  'whats-new',
  'install',
  'plugins',
  'play-on',
  'scrobbling',
];

const between = (html, start, end) => {
  const from = html.indexOf(start);
  const to = html.indexOf(end, from);
  if (from < 0 || to < 0) throw new Error(`No ${start} … ${end} in index.html`);
  return html.slice(from, to + end.length);
};

const content = (html, pattern, what) => {
  const value = html.match(pattern)?.[1].trim();
  if (!value) throw new Error(`A guide has no ${what}`);
  return value;
};

/** The home page's links and files, as seen from a folder below it. */
const fromFolder = html =>
  html
    .replaceAll('"../public/', '"../../public/')
    .replaceAll(', ../public/', ', ../../public/')
    .replaceAll('"./', '"../')
    // the home page's sections; not an icon's own <use href="#i-…">
    .replace(/(<a\b[^>]*\shref=")#/g, '$1../#')
    // a link to this guide's own folder, from the footer
    .replace(
      new RegExp(`(<a\\b[^>]*\\shref=")(${GUIDES.join('|')})/`, 'g'),
      '$1../$2/',
    );

/** A guide with the shared parts filled in. __SITE_URL__ is left for the build. */
export const completeGuide = (guide, home, folder) => {
  const title = content(guide, /<title>([^<]*)<\/title>/, 'title');
  const description = content(
    guide,
    /<meta\s+name="description"\s+content="([^"]*)"/,
    'description',
  );
  const name = content(
    guide,
    /<meta\s+name="page-name"\s+content="([^"]*)"/,
    'page-name',
  );
  const url = `__SITE_URL__${folder}/`;
  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'JSMusicDB',
        item: '__SITE_URL__',
      },
      { '@type': 'ListItem', position: 2, name, item: url },
    ],
  };
  const themeColors = [
    ...home.matchAll(/<meta name="(?:theme-color|color-scheme)"[^>]*>/g),
  ].map(([tag]) => tag);
  const icons = [
    ...home.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*>/g),
  ].map(([tag]) => fromFolder(tag));
  const card = [
    ...home.matchAll(
      /<meta (?:property="og:image[^"]*"|name="twitter:(?:card|image)[^"]*")[^>]*>/g,
    ),
  ].map(([tag]) => fromFolder(tag));
  const head = [
    '<meta name="robots" content="index, follow, max-image-preview:large" />',
    '<meta name="author" content="Lucien Immink" />',
    '<meta name="darkreader-lock" />',
    ...themeColors,
    `<link rel="canonical" href="${url}" />`,
    '<meta property="og:type" content="article" />',
    '<meta property="og:site_name" content="JSMusicDB" />',
    '<meta property="og:locale" content="en_US" />',
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    ...card,
    `<script type="application/ld+json">${JSON.stringify(breadcrumbs)}</script>`,
    ...icons,
  ].join('\n    ');

  // only the icons the page shows
  const header = fromFolder(
    between(home, '<header class="headerbar">', '</header>'),
  ).replace(`href="../${folder}/"`, '$& aria-current="page"');
  const footer = fromFolder(between(home, '<footer>', '</footer>'));
  const used = new Set(
    [...`${guide}${header}${footer}`.matchAll(/<use href="#([\w-]+)"/g)].map(
      ([, id]) => id,
    ),
  );
  const sprite = between(home, '<svg width="0" height="0"', '\n    </svg>')
    .split('\n')
    .filter(line => {
      const id = line.match(/<symbol id="([\w-]+)"/)?.[1];
      return !id || used.delete(id);
    })
    .join('\n');
  if (used.size) throw new Error(`No icon ${[...used].join(', ')}`);
  const theme = [...home.matchAll(/<input class="theme-radio"[^>]*>/g)].map(
    ([tag]) => tag,
  );

  const remember = between(home, '<script id="remember-theme">', '</script>');

  const parts = {
    head,
    top: [...theme, remember, sprite, header].join('\n    '),
    footer,
  };
  return (
    guide
      .replace(/\s*<!-- the name in the breadcrumb[^>]*-->/, '')
      .replace(/\s*<meta\s+name="page-name"[^>]*>/, '')
      // a function: a $ in a part is not a pattern
      .replace(/<!-- shared:(\w+) -->/g, (_, part) => {
        if (!parts[part]) throw new Error(`No shared part ${part}`);
        return parts[part];
      })
  );
};
