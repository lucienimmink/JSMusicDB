# JSMusicDB

A music player and database written using LIT and TypeScript. Using modern JavaScript to reduce the normal framework overhead JSMusicDB is less than 120KB while zipped.

## Screenshots

### Desktop

#### Light mode

![Screenshot of JSMusicDB in light mode](https://www.jsmusicdb.com/assets/screenshot-1.webp 'Screenshot of JSMusicDB in light mode')

#### Dark mode

![Screenshot of JSMusicDB in dark mode](https://www.jsmusicdb.com/assets/screenshot-2.webp 'Screenshot of JSMusicDB in dark mode')

#### Mini album details on scroll

![Screenshot of JSMusicDB showing Mini album details on scroll](https://www.jsmusicdb.com/assets/screenshot-8.webp 'Screenshot of JSMusicDB showing Mini album details on scroll')

#### Now playing screen with a spectrum analyzer

![Screenshot of JSMusicDB showing the now-playing screen](https://www.jsmusicdb.com/assets/screenshot-3.webp 'Screenshot of JSMusicDB showing the now-playing screen')

#### Now playing screen with classic LEDs

![Screenshot of JSMusicDB showing the Now playing screen with classic LEDs](https://www.jsmusicdb.com/assets/screenshot-7.webp 'Screenshot of JSMusicDB showing the Now playing screen with classic LEDs')

#### Now playing in the album art view

![Screenshot of JSMusicDB showing the now playing bar in the album art view in light mode](https://www.jsmusicdb.com/assets/screenshot-9.webp 'Screenshot of JSMusicDB showing the now playing bar in the album art view in light mode')

![Screenshot of JSMusicDB showing the now playing bar in the album art view in dark mode](https://www.jsmusicdb.com/assets/screenshot-10.webp 'Screenshot of JSMusicDB showing the now playing bar in the album art view in dark mode')

#### All artists start with the same letter

![Screenshot of JSMusicDB letter view](https://www.jsmusicdb.com/assets/screenshot-4.webp 'Screenshot of JSMusicDB letter view')

#### Endless list of all albums

![Screenshot of JSMusicDB albums view](https://www.jsmusicdb.com/assets/screenshot-5.webp 'Screenshot of JSMusicDB albums view')

#### Various playlists

![Screenshot of JSMusicDB playlist view](https://www.jsmusicdb.com/assets/screenshot-6.webp 'Screenshot of JSMusicDB playlist view')

### Mobile

![Screenshot of JSMusicDB in light mode](https://www.jsmusicdb.com/assets/screenshot-1-xs.webp 'Screenshot of JSMusicDB in light mode')
![Screenshot of JSMusicDB in dark mode](https://www.jsmusicdb.com/assets/screenshot-2-xs.webp 'Screenshot of JSMusicDB in dark mode')
![Screenshot of JSMusicDB showing the now-playing screen](https://www.jsmusicdb.com/assets/screenshot-3-xs.webp 'Screenshot of JSMusicDB showing the now-playing screen')
![Screenshot of JSMusicDB letter view](https://www.jsmusicdb.com/assets/screenshot-4-xs.webp 'Screenshot of JSMusicDB letter view')
![Screenshot of JSMusicDB albums view](https://www.jsmusicdb.com/assets/screenshot-5-xs.webp 'Screenshot of JSMusicDB albums view')
![Screenshot of JSMusicDB playlist view](https://www.jsmusicdb.com/assets/screenshot-6-xs.webp 'Screenshot of JSMusicDB playlist view')
![Screenshot of JSMusicDB showing the now playing bar in the album art view in light mode](https://www.jsmusicdb.com/assets/screenshot-9-xs.webp 'Screenshot of JSMusicDB showing the now playing bar in the album art view in light mode')
![Screenshot of JSMusicDB showing the now playing bar in the album art view in dark mode](https://www.jsmusicdb.com/assets/screenshot-10-xs.webp 'Screenshot of JSMusicDB showing the now playing bar in the album art view in dark mode')

## API keys

Add the following to your local `.env` file to use last.fm and fanart

```ruby
VITE_LASTFM_APIKEY=[your key]
VITE_LASTFM_SECRET=[your secret]
VITE_FANART_APIKEY=[your key]
```

## Development server

Run `npm run start` for a dev server. Navigate to `http://localhost:5173/`. The app will automatically reload if you change any of the source files.

## Build

Run `npm run build` to build the project. The build artifacts will be stored in the `dist/` directory.

## Screenshots for the README and app manifest

The screenshots in `public/assets/` are taken with `scripts/screenshots.mjs`. It drives your installed Chrome or Edge, plays an album from your own library and saves each view, in the theme set for it, as WebP: 1920×1040 for desktop and 651×951 (`-xs`) for mobile.

1. Start the dev server with `pnpm start` and keep it running.
2. Log in once: `pnpm screenshots --login` opens a Chrome window. Log in to your music server and Last.fm, then close the window. The session is kept in `.screenshots-profile/` (ignored by git), separate from your normal browser profile.
3. Take the screenshots: `pnpm screenshots`. It runs headless with the sound muted and logs each step; a full run takes about a minute.

Options:

| Option            | Default                                | Purpose                                    |
| ----------------- | -------------------------------------- | ------------------------------------------ |
| `--album <path>`  | first album under _Recently added_     | Album to play, as shown in the address bar |
| `--only 3,7`      | all screenshots                        | Retake only the listed screenshot numbers  |
| `--url <url>`     | `http://localhost:5173`                | Where the app runs                         |
| `--chrome <path>` | Chrome or Edge in the default location | Browser to use; `CHROME_PATH` works too    |

The list of screenshots, with their route, theme and settings, is the `SHOTS` array at the top of the script. The theme and the settings it changes are put back when it finishes. If you add or rename screenshots, also update the `screenshots` list of the manifest in `vite.config.js` and the images above.

## PWA

![Build and deploy](https://github.com/lucienimmink/JSMusicDB/workflows/Build%20and%20deploy/badge.svg)

Use [jsmusicdb](https://www.jsmusicdb.com) as frontend if you don't want to host your version.
