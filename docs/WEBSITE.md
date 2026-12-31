# Website and releases

[← README](../README.md)

- [Guides](#guides)
- [What's new](#whats-new)
- [One address for both](#one-address-for-both)

The promotional website for JSMusicDB lives in `site-src/`: `index.html` and `site.css`, with the screenshots and icons taken straight from `public/assets/`. Everything works without JavaScript; small inline scripts only remember the chosen theme (`site-theme` in `localStorage`) and add previous/next navigation (buttons and arrow keys) to the screenshot viewer.

Run `pnpm site:build` to build it into `site/` (ignored by git). It goes online with the app, see [One address for both](#one-address-for-both). The build, done by `scripts/build-site.mjs` with Vite:

- copies only the images and icons the page uses, into `site/images/` and `site/icons/`,
- minifies the stylesheet into `site/css/`,
- gives every file except `index.html` a content hash in its name, so the server can cache them for a long time (for example `Cache-Control: max-age=31536000, immutable`) while `index.html` itself is revalidated,
- uses relative URLs, so the site also works from a sub folder,
- fills in the absolute URLs that search engines and social cards need (canonical URL, Open Graph and X image, structured data) and writes `robots.txt` and `sitemap.xml`. They point to the address where the website is published, set with `SITE_URL` in your local `.env` file:

  ```ruby
  SITE_URL=https://www.example.com
  ```

  The build stops if `SITE_URL` is missing. `.env.local` or an environment variable (`SITE_URL=https://example.com/ pnpm site:build`) overrides it. It has no `VITE_` prefix, so it is never built into the app.

The page describes itself to search engines with a title and description, Open Graph and X (Twitter) tags, and JSON-LD structured data: the web app, its source code, its author and the FAQ. When you change a FAQ answer, change it in the JSON-LD in the `<head>` too.

The website's own images are in `site-src/images/`, made from the screenshots by `pnpm site:images` with your installed Chrome or Edge, and [ffmpeg](https://ffmpeg.org/):

- `social-card.jpg` (1200×630): the preview shown when someone shares the site,
- smaller copies of the hero screenshots (`-960`, `-325`), so phones and the small phone mock-up don't download the full-size ones,
- `skin-*` and `dac-*`: parts of screenshots, for the cards about skins and about a DAC. Those of the skins come from the [jsmusicdb-plugins](https://github.com/lucienimmink/jsmusicdb-plugins) repository, in a folder next to this one,
- an `.avif` copy of every screenshot on the page, about 40% smaller than the WebP. `site-src/index.html` only names the WebP: the build adds the AVIF for browsers that can show it, and stops if a copy is missing.

The `screenshot-plugin-*` images there are copies of those in `docs/screenshots/` in the [jsmusicdb-plugins](https://github.com/lucienimmink/jsmusicdb-plugins) repository. `pnpm site:images` copies them again, if that repository is next to this one.

They are kept out of `public/` so they don't end up in the app. To work on the page, open `site-src/index.html` in a browser. After retaking screenshots, run `pnpm site:images` and rebuild the site.

## Guides

Next to the home page there are `/whats-new/`, with the news of each version, and guides: `/install/`, `/plugins/`, `/play-on/` and `/scrobbling/`. Each is a folder in `site-src/` with an `index.html` that only has its own title, description and text. The build takes the header bar, footer, icons and social card from the home page, where a `<!-- shared:… -->` comment says so (`scripts/site-pages.mjs`), and adds the canonical URL and breadcrumb. So look at a guide after `pnpm site:build`, not straight from `site-src/`.

For a new guide, add its folder to `GUIDES` in `scripts/site-pages.mjs`, which also puts it in `sitemap.xml`, and link to it from the menu and the footer in `site-src/index.html`. The build marks the page you are on in the menu. Run `pnpm site:images` when it shows a screenshot the site didn't have yet.

## What's new

The banner on the home page names the newest feature, which has the first section of `site-src/whats-new/index.html`. The section `#new` on the home page shows the one that most visitors care about, which may be an older one: it is about skins now.

_What's new_ in the app's About is something else: the 25 newest versions of the [changelog](CHANGELOG.md), which the build takes from it.

## One address for both

[www.jsmusicdb.com](https://www.jsmusicdb.com/) has the website at the root, the app at `/app/` and the Cast receiver at `/cast/`. `pnpm build:deploy` (`scripts/build-deploy.mjs`) builds all of it into `deploy/` (ignored by git), and each release puts that on Netlify. A change to only the website needs no release: `pnpm site:deploy` publishes just that, and keeps the app that is live as it is, so nobody gets an update of it. It needs `NETLIFY_SITE_ID` and `NETLIFY_AUTH_TOKEN` in `.env`. Commit the website too, or the next release puts the old one back.

`pnpm bzd` builds and publishes both from the working folder, so only use it without unfinished changes to the app.

`deploy-src/` has what only that address needs:

- `netlify.toml`: which addresses are the app's, `noindex` for the app, and HSTS. How long files are cached is in `_headers`, which the build writes,
- `404.html`,
- `sw.js`: clears up the service worker of the app from when it was at the root. Keep it, as someone may open the app again after a long time.

The app and the website share an origin, and so the browser's storage: don't put third-party scripts on the website, as they could read the app's sign-in.

Hosting the app yourself takes none of this: see [Build](../README.md#build).
