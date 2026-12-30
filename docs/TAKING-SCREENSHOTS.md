# Taking the screenshots

[← README](../README.md)

The [screenshots](SCREENSHOTS.md) in `public/assets/`, which the README, the website and the app manifest use, are taken with `scripts/screenshots.mjs`. It drives your installed Chrome or Edge, plays "Arcana" from Epica's _Aspiral_ (or another track you choose) from your own library and saves each view in light and dark as WebP (`screenshot-<view>-<theme>.webp`): 1920×1040 for desktop and 412×915 (`-xs`, 20:9, at twice the pixels) for mobile, narrower than the 576px breakpoint so phones get their own layout.

1. Start the dev server with `pnpm start` and keep it running.
2. Log in once: `pnpm screenshots --login` opens a Chrome window. Log in to your music server, Last.fm and ListenBrainz (or skip Last.fm and ListenBrainz); the window closes by itself once all three are saved. The session is kept in `.screenshots-profile/` (ignored by git), separate from your normal browser profile.
3. Install the Spectrum analyser and VU meters plugins on your music server: Now playing shows them.
4. Take the screenshots: `pnpm screenshots`. It runs headless with the sound muted and logs each step; a full run takes about three minutes.

Options:

| Option                | Default                                | Purpose                                                                              |
| --------------------- | -------------------------------------- | ------------------------------------------------------------------------------------ |
| `--album <name>`      | `Aspiral`                              | Album to play, found with the app's search; or its path, as shown in the address bar |
| `--artist <name>`     | `Epica`                                | Artist of that album                                                                 |
| `--track <title>`     | `Arcana`                               | Track of that album to start at                                                      |
| `--only home,playing` | all screenshots                        | Retake only the listed views                                                         |
| `--size narrow`       | both sizes                             | Retake only the phone screenshots, or only the `wide` ones                           |
| `--drop <folder>`     | none                                   | Folder with an album, for the views of dropped files; without it they are left out   |
| `--output <folder>`   | `public/assets`                        | Where to save them, to compare with the ones in `public/assets/`                     |
| `--url <url>`         | `http://localhost:5173`                | Where the app runs                                                                   |
| `--chrome <path>`     | Chrome or Edge in the default location | Browser to use; `CHROME_PATH` works too                                              |

The list of screenshots, with their route, settings and sizes, is the `SHOTS` array at the top of the script. The sign-in screens are shown with `toggleLogin()`, so they need the dev server, and are filled in with the example account in `DUMMY_LOGIN` instead of your own. They are taken first, before any music plays: the script turns off _Save playlist state_ and reloads the app, so they show the default accent colour. The theme and the settings it changes are put back when it finishes. The screen of a Cast TV (`cast-receiver`, 1920×1080 and the same in both themes) is the receiver's own page from `site-src/cast/`, with a stand-in for Google's Cast SDK that plays the same track. After each navigation it waits until the network has been quiet for half a second, at most 8 seconds; the audio stream, which stays open while music plays, does not count. If you add or rename screenshots, also update the `screenshots` list of the manifest in `vite.config.js` and the images in [SCREENSHOTS.md](SCREENSHOTS.md).

## The same data every time

A screenshot should only change when the app does, so you can spot a regression by comparing a new run with the committed ones. `scripts/screenshots-mocks.mjs` therefore gives the app fixed data:

- **Last.fm and ListenBrainz** are not asked about your account: recently listened and loved tracks are made up, as are the numbers for the history plugin. Nothing is scrobbled during a run either. Link Last.fm with `--login`, as the home page uses its data.
- **The date** is always 19 December 2026, 21:00, in the Amsterdam time zone.
- **Albums added to your collection after that date** are left out. If you remove or retag older ones, the screenshots do change.
- **Play on** lists made-up devices: a Cast TV, two DLNA devices, the JSMusicDB app on a phone and a computer, and the DAC player. Your server's own devices are left out, and every call to a device is answered without reaching the server. The app runs as the installed app, so it lists other JSMusicDB apps and can be played on; its registration is answered too, so none of your devices sees it.
- **The playing track** is held at one minute, fully loaded, and the visualizers get the same sound every time. Only the stereo spectrogram needs one that changes, so its screenshots differ a little from run to run.

Album art still comes from your server and the online sources.
