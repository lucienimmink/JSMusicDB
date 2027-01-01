# Changelog

All notable changes to JSMusicDB are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Up to 5.10.1, versions that came out on the same day are described together under
the last one of that day.

## [Unreleased]

### Added

- Right-click a track to open its menu at the pointer, or hold it on a touch
  screen. The Menu key opens it too. With Shift you get the browser's own menu.
- In Browse, a right-click on an artist or album opens a menu too: play or queue the
  album, show its art or the artist's photo large, and what plugins add to the page
  of an artist or album, such as _Biography_. Where there is nothing, as with
  Various Artists, you get the browser's own menu.
- The up and down arrow keys go along the tracks of a list, such as an album or a
  playlist, and Enter plays one. Browse could do so already.
- The header bar of the installed app fades while you use another window, as the
  title bars of your system do.
- Plugins can do more, so new things need a new version of the app less often:
  add items to the menu of a track, pick what follows when a playlist ends
  (Preferences › Playback › _Continue with_), find album art, and show a panel on
  the page of an artist. They can also open a small window that stays on top of other
  apps. The new
  [Mini player](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/mini-player)
  does so: with the album art, the app's seek bar, your visualizer or the lyrics, and
  a menu with what your other plugins add to Now playing. A click on the art brings
  JSMusicDB itself to the front. It has the look of your skin: with one that has
  frosted glass, it floats over the blurred album art. See
  [Writing plugins](PLUGINS.md).
- Search marks what you searched for in the names it found.
- Drag the bar on the lock screen of your phone, or in the media controls of your
  system, to move to another place in the track. That works too while you follow
  another device.
- A screen reader says which track starts, while you use the app. It needs a browser
  that can (`ariaNotify`), such as Chrome 141, Firefox 150 or Safari 27.
- iTunes is a source of album art too, for albums the other sources have no cover of.
- Icons in the menu of a track, also for what plugins add to it. A skin says whether
  menus have icons, as they do in its system (`--menu-icons`).
- A skin can set how the header bar looks while another window is in use
  (`--headerbar-inactive-…`), how wide scrollbars are (`--scrollbar-width`), more of a
  tooltip (`--tooltip-…`),
  whether the page stretches or bounces at its ends (`--overscroll`), and whether
  you can feel a switch on a phone (`--haptics`).
- A skin can have the times beside the seek bar on Now playing as plain text, in
  place of in a pill, or give that pill other colours and corners (`--play-times`,
  `--play-time-…`). All skins of the plugins have plain text.

### Changed

- The groups in Preferences › Plugins are closed at first, each with its number of
  plugins, and tell when one of them failed to load. There are more groups, such
  as _Now playing and sound_ and _Playlists and queue_, so little is left under
  _Other_.
- To Now playing, the player's glass is the first thing to go. On the way back
  it is there before the art, the titles and the buttons land on it. A skin
  sets how long it takes with `--playing-player-motion`.
- On wide screens the player bar has a menu (⋯) too, with everything plugins add to
  Now playing, such as _Lyrics_, _Volume_ and _Mini player_. Before, some of it had a
  button on the bar, and the rest was only on Now playing. A skin can have them all
  as buttons on the bar instead (`--player-plugins`).
- _What's new_ in About has the 25 newest versions, with a link to the older ones,
  so an update takes less to download.
- The app at www.jsmusicdb.com no longer runs code that gets into its page from
  elsewhere, such as an inline script (a Content Security Policy). Until now the
  browser only reported it. Plugins and your own server work as before.
- A long pattern of the naming scheme, in Preferences › Library, goes on on the next
  line, so that you see all of it.
- The text of buttons is in the middle of them with any font, where it could be a
  pixel too high.
- As the app starts, the rows of Recently listened clear up from the top down.
- _Prepare album art_ can't be used until 29 January 2027. Every JSMusicDB shares
  one Cloudinary account, and that is at its limit. Art you come across still
  shows, and the button comes back by itself.

### Removed

- Artist radio and Radio by preference, also in the menu of a track. The
  [Radio plugin](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/radio)
  has them now. Install it to keep them on the Playlists page and in the menu.
- The playlists with your loved and most played tracks and your Weekly Jams. They
  are plugins now: [Last.fm playlists](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/lastfm-playlists)
  and [ListenBrainz playlists](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/listenbrainz-playlists).
  Install them to keep these on the Playlists page.
- The feed of new releases in Preferences › Library. The
  [New releases plugin](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/listenbrainz-releases)
  takes its place: it asks ListenBrainz itself, without an account or a feed, and
  says what each one is, such as _Album_ or _Single_. Install it to keep new
  releases on the home page and the page of an artist, where they are under the
  albums now.

### Fixed

- On the day after the clock went forward, Home had what you played the day before
  as _today_.
- A tooltip goes when a menu opens.
- The menu of the player on a phone stays on the screen when it is long, as with many
  plugins or devices to play on: it opens above its button, and what does not fit
  scrolls.
- Once you close the player, large album art no longer says that a track is paused,
  also when it played on a DAC, TV or speaker.
- In Browse, a filter on the artists could leave rows that belonged to another artist:
  a right-click then gave the browser's own menu.
- After an upload, _Not in collection_ goes from a dropped track once your collection
  has it, also when another scan ran at the time or the server gave the file another
  name.
- A file you drop while a DAC, TV or speaker plays, plays on this device, and a
  message says so. Before, nothing played.
- Browse stays where you are when the next track plays. It no longer jumps to the
  playing album while you look at another artist or type in a filter; back at the
  playing album, it follows again.
- A plugin's text setting shows its subtitle, below the field.
- Preferences › Plugins no longer asks the server for the icon of a plugin that is
  off, which it does not give.
- The player's frosted glass blurs what is behind it from the start as it slides
  in or away, instead of only once it is in its place.
- A scrobble that Last.fm or ListenBrainz does not take, because the service or
  your network is away, is no longer lost. It waits on the device and is sent
  later, with the time you played it. The same goes for a track you love or
  unlove. Last.fm takes scrobbles of up to 14 days old.
- The tooltip of something tall, such as album art, shows again at the pointer.
- Art that no service has is no longer reported as an error in the browser's
  console.

## [5.15.1] - 2026-12-31

### Added

- The seek bar shows what has loaded for music on a DAC player too. It needs
  node-mp3stream 9.1 and DAC player 0.7.

### Fixed

- The seek bar shows what has loaded for every track again. A track that loaded
  while the one before it played, or one of a cue sheet, showed nothing.

## [5.15.0] - 2026-12-30

### Added

- _New releases_ on the home page also reads Atom feeds, such as your _Fresh
  Releases_ from ListenBrainz: set
  `https://listenbrainz.org/syndication-feed/user/your-name/fresh-releases` as
  the feed in Preferences › Library. Its releases link to MusicBrainz.

### Changed

- The feed of new releases is read once an hour. Before, every artist page read
  it again.
- To Now playing and back, the seek bar, the titles and the play, previous and
  next buttons move to their new places along with the album art. A skin can
  choose what moves, and how, with `--playing-*`.
- With a skin that has the seek bar as a slider, the player bar has it too, as on
  Now playing.
- Where the seek bar is a slider, what has loaded shows more clearly, and a skin
  can set its colour with `--seek-buffered`.

### Fixed

- The app keeps following a DAC player or another device it plays on when the
  server restarts. Before, it could take the music back, or stay on the track
  that played then.
- When another app plays its own music on the device you play on, this app says
  so and pauses, and _Play_ brings your music back there. Before, _Play_ did
  nothing until you chose another track.

## [5.14.2] - 2026-12-30

### Added

- When your server collects telemetry, the app also reports what its content
  security policy blocks, or would block. Before, only the browser's console
  said so.

### Changed

- _What's New_, in _About JSMusicDB_, shows this list in the app itself, also
  without a connection. Before, it was a link to GitHub. A skin can shape the
  text in it, with `--text-line-height`, `--font-mono`, `--code-…` and
  `--link-line`.
- The page moves along smoothly when the banner that says your server can't be
  reached comes and goes. Before, it jumped down and up.

## [5.14.1] - 2026-12-30

### Changed

- The app signs in for the collection file too, so that a server can keep it to
  its own accounts.
- After too many failed sign-ins, the sign-in page says so, and how long to wait.
  Before, it asked to check your username and password. That takes node-mp3stream
  8.12.0.

### Security

- www.jsmusicdb.com sends security headers: no other site can show the app in a
  frame, and browsers keep to the file types the site says. A policy for what the
  app may load is only tried out for now: the browser's console says what it
  would block, and nothing is blocked.

## [5.14.0] - 2026-12-30

### Changed

- Nearly all album art comes in one size, instead of one for every list, window
  and screen; only large art has sizes of its own. It is also the size
  _Prepare album art_ makes ready, so art prepared on one device is mostly ready
  for the others too.
- Album art comes straight from your own server when it has it in a small size,
  without Cloudinary in between. That takes node-mp3stream 8.11.0, and
  art-downloader with `THUMBNAILS`; other art shows as before.

## [5.13.2] - 2026-12-29

### Fixed

- A track that played on another device plays there again after it was stopped,
  as when you drop files and then go back to it. Before, each try failed with
  _Unable to seek on the device_. The same goes for a DAC player or a JSMusicDB
  app that restarted.

## [5.13.1] - 2026-12-29

### Changed

- **Exclusive or shared is chosen in Preferences**, for each DAC player: in
  Playback, under _Play on_. The switch in the Play on menu is gone, as it looked
  as if it said where the music plays. The menu still says how each DAC is used.

### Fixed

- When a DAC can't be used exclusively, the choice goes back to _Shared_, with
  the reason below it.
- On a phone, a choice in Preferences no longer cuts off what is chosen when the
  text beside it is long.

## [5.13.0] - 2026-12-29

### Added

- A skin can give the headings in lists (letters, years and discs) the look they
  have on its system: their text, height, corners and lines. The skins of the
  systems do so, in their new versions.

### Fixed

- A jump to a letter or year ends exactly at its heading. Before, the end of the
  previous one stayed in sight above it.

## [5.12.1] - 2026-12-29

### Fixed

- _Prepare album art_ asks again, after a few minutes, for art that Cloudinary
  could not get in time. Before, it was skipped and counted as ready.

## [5.12.0] - 2026-12-29

### Added

- _Prepare album art_ in Preferences › Library › This device looks up the art of
  all artists and albums, and has Cloudinary make it ready, so it shows sooner.
  The header bar shows how far it is, and you can stop it and go on later.

## [5.11.10] - 2026-12-29

### Changed

- The app keeps nothing in localStorage any more. The look it starts with, which
  albums share their name and the room for plugins on the homepage come from
  IndexedDB, which doesn't hold up the page while it is read.

## [5.11.9] - 2026-12-29

### Fixed

- Album art is downloaded at the size it shows, for your screen. In Browse,
  Recently listened, New releases, and on phones the player and an album's page,
  it was up to four times as wide and high as that.

## [5.11.8] - 2026-12-29

### Fixed

- Album art that Cloudinary can't get at that moment no longer stays away: it
  comes from where it was found, until Cloudinary has it. Before, it could be
  gone for a while after the album art cache was cleared.
- Album art that is too large for Cloudinary, over 10 MB, makes way for that of
  another service.
- _Clear_ album art in Preferences also forgets what services answered about it.

## [5.11.7] - 2026-12-29

### Added

- **Album art shows that it is loading**: a spinner in its middle, once it takes
  longer than a moment.

### Changed

- Album art is asked for calmly: at most two lookups and six images at once, and
  those for art that has left the view stop. What Now playing and the player
  show goes first.
- Art that wasn't found is looked for again each time it comes into view, unless
  the service that was asked says to wait.
- An album's page shows the art you clicked at once, until its own size is there.

### Fixed

- Album art keeps its rounded corners while it grows into the art on another
  page, or into the large art. Skins with large corners showed it most.

## [5.11.6] - 2026-12-29

### Changed

- **Recently listened moves along with the music.** On the home page a row opens
  as a track starts and closes when it stops, in place of a jump. A track that
  was scrobbled keeps its row: "Playing" makes way for the time. Skins can say
  how, with `--row-motion`, `--row-easing`, `--row-shift` and `--row-scale`.

## [5.11.5] - 2026-12-29

### Changed

- In light, the colours of the album art behind Now playing and an album's header
  are about twice as strong. They were hardly visible.

## [5.11.4] - 2026-12-29

### Added

- **Names below the art, for skins.** A skin can have the name of an album or
  artist in a grid below its art instead of over it, at the start or in the
  center, as the music players of its system do: `--tile-text` and
  `--tile-align`. JSMusicDB's own look keeps them over the art.

## [5.11.3] - 2026-12-29

### Changed

- In dark, the background of Now playing and of an album's header has deeper
  colours, under a black veil in place of a grey one. Text on it is easier to
  read, most of all with white album art. The screen on a Cast device has the
  same colours now.

## [5.11.2] - 2026-12-29

### Changed

- The header of an album has the softer background of Now playing: the colours of
  the album art, in place of a faint picture of it. Skins with frosted glass have
  it too.

## [5.11.1] - 2026-12-29

### Fixed

- The large art you open on Now playing or on an album's page is as large as the
  window has room for. It was as small as the image itself, such as the 300
  pixels of Last.fm.
- Album art from Last.fm is sharper where Last.fm has the original. Art that was
  found before stays as it is until you clear the album art cache in Preferences.

## [5.11.0] - 2026-12-28

### Added

- **Visualizers move along while a DAC player plays.** Now playing plays the same
  music here without a sound, in step with the DAC, for the visualizer to listen
  to. That downloads the music a second time, so it only happens while a
  visualizer shows. Cast and DLNA devices still have none.

## [5.10.2] - 2026-12-28

### Changed

- **Now playing has a softer background**: only the colours of the album art are
  left, in place of its blurred shapes. In light it is brighter too, so that
  dark art no longer turns it grey. Skins with frosted glass have it too once
  they are updated; the others keep the background they had.

## [5.10.1] - 2026-12-28

### Added

- **A DAC player says whether it is exclusive or shared**, under Play on, with an
  icon of its own for each. A switch next to it changes that: exclusive, the DAC
  gets every bit as it is; shared, other programs can use it too. Music that
  plays goes on after a short silence. It needs node-mp3stream 8.10 and
  player 0.6.0.
- **The equalizer and the balance work on a shared DAC too.** While your music
  plays there, turn on _Use on_ with its name in Preferences › Playback. It is
  off at first, as a preset for your headphones sounds wrong on speakers. A
  change is heard while the music plays. It needs the same versions.
- **A skin can show a handle on Now playing** on a phone, to pull the playlist
  up with, or to tap. Material You does. With it, a swipe on the art or the
  controls no longer opens the playlist.
- **Credits name the people who helped**, in About JSMusicDB › Credits.

### Changed

- **Play on keeps devices of a kind together**: first your DAC players, then
  JSMusicDB on your other devices, then Cast and then DLNA, each by name.
- **The DAC player follows your ReplayGain preference** on a device it shares
  with other programs, also when you change it while the music plays. Before,
  ReplayGain was always on there. It needs node-mp3stream 8.9 and
  player 0.5.0.
- **The first load shows how far it is**: on a slow connection a progress bar
  takes the place of the spinner while your library is downloaded, in the look
  of your skin.
- **A device that is paused is offered too**: the bar to follow what plays on
  another device shows when its music is paused, so you can start it again from
  here. A device that plays goes first.
- **Now playing fills a phone's screen**: the bar with the views slides away
  while music plays there, and comes back with the page you came from.
- **Search results follow your skin**: artists, albums and tracks are in the
  same cards and rows as in the rest of the app, with the columns, stripes and
  sizes of the skin. Tracks have their ⋯ menu here too, and choosing one opens
  its album at that track.
- **A search with more than 100 results says how many there are**, beside the
  heading, in place of a warning.

### Fixed

- **The first letter you search for no longer makes a large library stutter**:
  what a search looks in is made ahead, when the app has nothing else to do.
- **Tracks of artists that share a name are found**, such as for a playlist you
  drop: only those of the first artist with that name were. Fixed in MusicDBCore
  by [@rsb1813](https://github.com/rsb1813)
  ([MusicDBCore #14](https://github.com/lucienimmink/MusicDBCore/pull/14)).
- **A search that finds nothing says so**, rather than leaving the page empty.

## [5.9.0] - 2026-12-27

The look of your own system. This version takes the place of the 5.6.0 to 5.18.0
that came out before it, within a day.

### Added

- **Queue an album on a device you follow**: it is added to the playlist there,
  while the music plays on. It needs node-mp3stream 8.6 and this version of
  JSMusicDB on that device; without them the button stays faded, and says so.
- **Queue says that it worked**, on this device too.
- **A skin can set the size and weight of the title** on the loading screen, with
  `--loading-title-size` and `--loading-title-weight`.
- **A skin can lay out the rows of tracks**: what they show, in which order and
  how wide, and on wide windows with the artist, album and file type in columns
  of their own (`--track-…`).
- **A skin can give rows of tracks the look of a table**: lower ones where they
  have columns (`--track-columns-…`), a colour over every other row
  (`--track-stripe-bg`), another line between them or none (`--track-line`),
  round corners, and another background for the playing one.
- **A skin can say how buttons look that can't be used**: faded, or in colours of
  their own (`--disabled-opacity`, `--button-disabled-…`).
- **A skin can shape the loading screen**: with the app's icon, as on Android and
  Windows, or only a spinner, as on a Mac (`--loading-…`).
- **Play on can be turned off**, for those who don't use it: _Play on other
  devices_, in Preferences › Playback, for each device on its own. Turned off,
  there is no Play on button and nothing to follow, and the app doesn't load the
  code for it. Music that plays on another device then comes back to this one.
- **Less transparency and more contrast** when your system asks for it, with
  any skin. Without transparency nothing shows through the player, headings and
  dialogs, and the player is a bar along the bottom. With more contrast, text is
  black or white, dimmed text is clearer, and buttons, cards and dialogs have a
  line around them. Not every browser passes the transparency setting on.
- **A skin can shape the play button**, with the custom properties
  `--play-button-…` and `--player-button-radius`, and give the seek bar on Now
  playing a size of its own, with `--seek-track` and `--seek-thumb-…`.
- **Follow what another device plays**: Play on has a second group, _Playing on
  other devices_, with the JSMusicDB apps of your account that play something.
  With nothing playing here, a slim bar offers it: _Desktop plays_, with
  _Follow_. Choose one to see its track and playlist here, and to control it: play and
  pause, skip, seek, shuffle, pick a track or start an album there. The music
  stays that device's, which goes on when you stop following with the ×, and
  your own is back as you left it, paused. Needs the installed app on both
  devices, and node-mp3stream 8.5.
- **Skins**: a plugin can give the whole app another look. With one or more of
  them, Preferences › Appearance has a choice between the skins and the app's
  own look, for this device: the modern ones, with frosted glass, and the
  classic ones. The
  [plugins](https://github.com/lucienimmink/jsmusicdb-plugins) have them after
  Android, Windows, macOS, GNOME, KDE Plasma and six more Linux desktops. See
  [the plugin docs](PLUGINS.md#skins-hostskins) to make one.
- **A skin that follows your system**: the System plugin uses Fluent on Windows,
  Aqua on a Mac or iPhone and Material You on Android. On Linux you say which
  desktop you have. When that skin is missing, a toast says so and the app has
  its own look.
- **Skins look and work as their system does**. A skin can have its own:
  - icons, font, corners, buttons, fields, switches, tabs, menus, tooltips and
    scrollbars, and toasts, with their place;
  - place for the views (in the header bar or along the side), the menu, the
    back button and the titles;
  - size and place of dialogs, on phones too, and layout of Preferences: tabs, a
    list along the side, a drawer or a page. On phones it can start with a
    list of its pages;
  - loading indicator, progress bars, popovers and the card that shows when you
    drag files over the window;
  - sliders, also the seek bar on Now playing;
  - order of the buttons in a question, and side of a dialog's close button;
  - outline of what has the focus, and a ripple where you press, as on Android;
  - speed of animations, and a floating player or a bar along the bottom.
- **Skins have the forms of their system**, on wide and narrow windows each in
  their own way: Preferences and other forms as cards, in two columns or plain;
  labels in, beside or above a field; switches or check boxes; and fields,
  number buttons and choice menus as the system has them.
- **Skins have their own jump list**, the letters or years you get from a
  heading in Artists, Albums and Years: a dialog, a popover at the heading, the
  whole window, or a strip along the side on phones.
- **The accent colour of your system, for skins**: a skin can use it when there
  is no colour of the album art. It works in Firefox, and in Chrome and Edge
  with JSMusicDB installed as an app; other browsers do not tell it.
- **Headings in lists**: choose in Preferences, under Appearance, whether they
  stay in sight while you scroll or scroll along. The default is that of the
  skin.
- **Plugins can control the volume**, on this device and on a TV or speaker that
  allows it: see [host.volume](PLUGINS.md#volume-hostvolume). The new
  [Volume](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/volume)
  plugin has a slider, which opens at its button on the player.
- **A plugin's small panel can open over another plugin's**: the volume slider
  does not close the lyrics. For plugins this is `onTop` of
  [host.nowPlayingOverlays](PLUGINS.md#now-playing-overlays-hostnowplayingoverlays).
- **Update plugins from a folder**: Preferences › Plugins has a button to choose
  a folder. The plugin zips in it and in its subfolders that are newer than the
  installed ones are updated; the same or a lower version is skipped. It asks
  before it installs plugins that are not on the server yet.

### Changed

- **Buttons to choose one of**, such as the style in the main menu and the
  period in Listening history, look as in GNOME: a trough with the chosen one
  raised in it. A skin can give them the shape of its own system.
- **The Playlists page shows an album as Browse does**: with its art and details
  above the tracks, and a heading for each disc.
- **The music goes on at the end of a playlist**: the next one is made while the
  last track plays, and its first track loads near the end, as between other
  tracks. When you skip the last track before it is ready, a message still says
  that it is on its way.
- **What plugins add to the home page comes last**, below _Recently added_ and
  _New releases_.
- **_Be the remote for_** is what the Play on menu now calls the devices you can
  follow, instead of _Playing on other devices_.
- **_Queue album_ shows that it can't be used** while you follow another device,
  as you can't add to its playlist.
- **The app starts in your skin and theme** from the first moment. There is one
  loading screen rather than two, and it stays empty for the first half second:
  most of the time the app is there by then.
- **Play here from other devices**, in Preferences › Playback, says that your
  other devices can also see and control what this one plays.
- **The accent colour is one you see on the album art**: its strongest hue, where
  it was the average of the whole cover. A red logo on black now gives red, not
  a dull grey, and red with green no longer gives brown. The Cast screen takes
  its colour the same way.
- **Play on from the album art**: while paused, a click on the art on Now
  playing, with the pause symbol over it, plays on. While it plays, a click
  on the small art next to a visualizer still opens the large art.
- **The artist in the header bar** is dimmed instead of in the accent colour. It
  still leads to the artist.
- **Browse with columns**: the album's name above the tracks, and above the
  playlist when that is an album, is no longer a link. It led to the same view.
- Preferences › Plugins groups the plugins by type: skins, visualizers and
  other.
- Escape also closes a plugin's panel while a slider in it has the focus.

### Removed

- The title of an album no longer runs from the accent colour into the text
  colour.

### Fixed

- **With shuffle on, tracks you added with Queue are played**: the shuffled order
  left them out. The playlists on the screen show them at once, too.
- **No more line between the player and the navigation bar** on some phones,
  with a skin that has them against each other: what was behind them showed
  through.
- **An album from another device has its track numbers** in the playlist: one that
  you follow, or that is played here from another device. The playlist on Now
  playing has a heading for each disc, for an album with more than one.
- **The buttons of a message**, such as the × that closes it, work while a dialog
  is open. The click went to the dialog before.
- **The end of a playlist** no longer looks as if nothing happens while the next
  one is being made, which can take a while: a message says so, until the music
  goes on. When it fails, you are told, and the player is paused rather than
  silent. Choose something else or close the player in the meantime, and the
  next playlist no longer takes its place.
- **No empty player** when the app opens on a device that never played anything.
- **Play on** has every device again after two apps connect to the server at the
  same moment, as when it restarts: one of them could be missing.
- **Play on another device** says so when the app there needs a click before it
  may play sound. It waited for that click without a word, and what you did
  after it waited too.
- **Two editions of an album have a cover each**, such as a remix next to the
  original: the second had that of the first. They are albums of their own with
  scanner.py 3.5 (node-mp3stream 8.3) and other MusicBrainz releases in their
  tags.
- **Headings that stick while you scroll** sit right under the header bar again on
  phones and small windows, where they left a gap. While the server cannot be
  reached, they no longer slide under the message about it.
- **Smaller album art** on Now playing stays small while another device plays.
- **Updating your collection**: while the server gives no percentage, the bar
  moves instead of staying empty.
- A plugin that is updated while its old version is still loading starts right
  away. It stayed off until the app was opened again.
- The buttons of a question stand above each other when their labels do not fit
  beside each other.
- The tabs of Preferences show their whole labels on phones.
- **Browse with columns**: after a jump to a letter, that letter and its first
  artists show below the search field instead of behind it. So does the artist
  you go to with the keyboard.

## [5.5.10] - 2026-12-25

### Added

- The website has guides to
  [installing a music server](https://www.jsmusicdb.com/install/),
  [plugins](https://www.jsmusicdb.com/plugins/),
  [Play on](https://www.jsmusicdb.com/play-on/) and
  [scrobbling](https://www.jsmusicdb.com/scrobbling/).

### Changed

- The album art behind Now playing is centred, also from top to bottom.
- The app is at [www.jsmusicdb.com/app/](https://www.jsmusicdb.com/app/) now,
  and [www.jsmusicdb.com](https://www.jsmusicdb.com/) is the website. You stay
  signed in and keep your settings. Install the app again from its new address
  if the installed one opens the website. Old links to pages of the app no
  longer work.
- Hosting the app yourself: `APP_BASE` builds it for a folder of your server.
  Without it, nothing changes.
- Now playing has larger buttons on wide windows, and more air between the
  progress bar and the titles, also with small album art.

### Fixed

- A file of the app or the website that is missing is no longer remembered as
  missing for a year.

## [5.5.7] - 2026-12-24

### Added

- Tooltips in the app's own style, in place of the browser's, also for what
  plugins add. They show for the mouse and for the keyboard.

### Changed

- Now playing has more air on phones: the time, the titles and the buttons use
  the height the album art leaves, and the play button is larger. A short screen
  keeps them close together.
- Albums has a stack of covers as its icon.
- Albums without art show a CD case in place of a record, and on cards the
  placeholder sits above the label.
- Album art from your own server is remembered, as other art already was. The
  app asked the server for it again each time it showed.
- Art that is on the page more than once is looked up once, and art that nobody
  has is not asked for again for ten minutes.
- The album art behind Now playing is seen through frosted glass, as behind the
  player and dialogs, and more of its colour shows.
- On phones the titles on Now playing are larger and further apart, where the
  screen has the height for it.
- The app is a smaller download: comments and indentation in the components' CSS
  are left out of the build. At the start it loads 5% less JavaScript.
- Album art and artist photos are sharper on phones and other screens with a
  high pixel density: the app asks for up to twice the size. Small covers are
  no longer enlarged before they are sent.
- The playlist over Now playing sits further from the edges, so it stands apart
  from the lyrics when both are open.
- The tabs in Preferences fade from one to the next.
- Back closes an open dialog, such as Preferences, and leaves the page behind it
  as it is. From a page inside the dialog, such as Equalizer, it goes back to
  the dialog first. On phones and smaller windows, it closes the playlist on Now
  playing too.
- The playlist on Now playing opens over the page as a panel of frosted glass on
  wide windows, with a button next to Love and Shuffle, and stays open the next
  time. On smaller windows and phones it is a sheet that slides up: swipe it up
  and down, or use the same button. It shows the playing track in the middle,
  and follows it.
- New icons: a record for Albums, and books for Library in Preferences.
- A paused track is easier to see: its art in the player and on Now playing is
  darker with a pause symbol on it, and the progress bar is dimmed rather than
  pulsing. That includes the track that is ready to play on after a restart.
- Another track slides in as one: its art, its titles and the background of
  Now playing move together, and the old ones make way. That goes for a track
  that follows by itself too, not only for Next and Previous, and skipping on
  halfway goes on from there.
- Pages crossfade under the bars and the player, which stay as they are.
- The player slides away as Now playing opens, while its art grows into the
  large art, and comes back the same way. With small art the whole player
  grows into the panel there. It rises from the bottom when the
  music starts.
- Everything that moves or fades takes 0.2 seconds.
- Closing the player slides it out at the bottom as it fades.
- Behind a dialog, and while files are dragged over the window, the page is
  behind frosted glass.
- With reduced motion set on the device, pages and grids no longer move.
- Search is faster, and finds words in any order: "zeppelin led" finds Led
  Zeppelin. Every word has to be there; only when nothing has them all, a
  word may have a typo.
- Loved tracks, most played tracks, Weekly Jams and plugins find more of the
  collection: tracks as a guest on a compilation, and names that differ in
  accents, punctuation or a suffix such as "(Remastered)". A live version is
  never taken for the studio track.
- "The A Team" is listed under A, no longer under T as "TEAM". Bookmarks of
  such an artist no longer work.

### Fixed

- _Clear_ album art in Preferences clears all of it, and the page shows it anew
  at once. The app kept using what it remembered until you reloaded it.
- An album or artist whose image no longer loads gets a new lookup, where it
  kept its placeholder until all art was cleared.
- On narrow screens the art behind Now playing is in the middle and covers the
  page. It was off to the left.
- Going to a page right after another no longer leaves an empty page, when the
  first one took longer to load.
- Preferences no longer jumps while Library loads: what the server still has to
  say is in its place already, greyed out.
- The Playlists page opens with the chosen playlist and the whole list at once,
  without "No playlist chosen" first. A spinner shows only when it takes longer
  than 0.6 seconds.
- Dropped files show at once that the collection has them, where they could keep
  saying "Not in collection".
- Dropped files that are ready to play stay marked as paused once they are
  matched with the collection.
- The art on Now playing has its rounded corners.
- The panel of a plugin on Now playing, such as Lyrics, no longer flickers
  while it loads the next track: it stays as it was until there is an answer.
- An artist whose name starts with an emoji no longer keeps the whole
  collection from loading.
- An album with ten or more discs has them in order.
- Playing on from album to album no longer keeps going round the same few
  after an album of several artists. Such an album plays with its first
  artist.

## [5.5.1] - 2026-12-23

### Added

- With node-mp3stream 8.2, Preferences › Collection has a switch for each
  web service the server asks for missing MusicBrainz IDs: ListenBrainz,
  MusicBrainz and Last.fm. Turn off one that is slow; the server then looks
  IDs up without it, in every scan and lookup, until it is on again. A
  service whose token or key the server lacks can't be switched. With an
  older server there are no switches.
- With node-mp3stream 8.5, the scan popover says what the lookup of
  MusicBrainz IDs does: indexing the MusicBrainz data, once for each new
  dump, or how many artists and albums are done and found, the one looked up
  now and with which service, and the services skipped until the next
  lookup. With an older server it shows as before.
- A banner under the header bar says when your server can't be reached, or
  when you're offline, after 5 seconds without a connection. Retry, or the
  device coming back online, connects again at once.
- A tap on the version in About, or under About › Troubleshooting, checks
  for a new version right away, and a toast says what it found. What's New,
  the changelog, is a link in About now.
- About › Troubleshooting says when this version was built.
- **Play on another device**, with node-mp3stream 8.3: the app that plays
  gets your whole playlist and plays on through it by itself, without a gap
  between tracks, and Play on there doesn't offer the phone that plays on
  it. A device that drops off the network leaves the list within 90
  seconds.

### Changed

- Closer to Adwaita: secondary text is dimmer, the focus ring is the accent
  at half strength, and header bars are 47px high.
- Destructive buttons, such as unlinking an account, are red with white
  text, as Adwaita's.
- The album art viewer's close button is a small dark round button over the
  art, as on an image in Adwaita apps.
- On phones, dialogs are a bottom sheet, as Adwaita's: the width of the
  screen at its bottom, with rounded top corners, sliding up. They used to
  fill the screen.
- Plugin panels on Now playing use the same frosted glass as the track's
  details.
- In the Now playing menu, the Play on heading looks like the section
  headings of the main menu.
- Flat icon buttons look and behave the same everywhere: a track row's menu
  button takes the app's hover and pressed shades, and the buttons of the
  header bar and the search bar fade between them as the others do.
- The release alert on an artist page reloads the release feed only when
  the feed changes, not with every change in Preferences.
- With node-mp3stream 8.4, a Cast device shows the same album art as the
  app, also for albums the server has no art for in its cache. A DLNA
  device gets it when the server has none. Art you chose yourself stays in
  this browser, and the device shows the server's art instead.

### Fixed

- The popover of a MusicBrainz ID lookup keeps its size, whatever the name
  of the artist or album it looks up: the name has a line of its own, and is
  cut off when it is too long.
- The popover of a scan, lookup or upload no longer rewraps its text as the
  percentage counts up: the percentage is below the progress bar, with the
  time left.
- The connection to your server comes back by itself after the server, or
  a proxy before it, answered with an error, such as while it restarts.
  Until a reload, scans, plugin changes and playback on other devices did
  not show.
- The scan progress ring no longer stands still while the server sends a
  percentage with decimals.
- Now playing, and the plugin panels on it, start right under the header
  bar again: a 3px strip of the art showed between them.
- A Cast device shows the album art of a track that plays before the app
  has shown its art, such as after Next to another album. The app looks the
  art up before it starts the track, for two seconds at most.
- A Cast device also has the art of the next three tracks when it moves on
  to them: the app looks it up as soon as they are queued, and sends them
  again once it has found it.
- The Replace in collection dialog tells a screen reader which copy is
  better for each value, as the label of a dropped file already did.
- The Albums jump list opens at the letter you were at, as Artists and
  Years already did.
- The JSMusicDB Cast receiver no longer shows Cast's own player controls
  over its screen for a few seconds with each new track.
- A toast shows above an open dialog, such as Preferences or About, instead
  of behind it.
- When a device you choose under Play on doesn't play the music, it goes
  back to the device it played on before, and a toast says so, instead of
  stopping with an error.
- The JSMusicDB Cast receiver plays music on a Google TV: it refused every
  track at once (error 905), because its audio element wasn't on the page.
  With the debug overlay on, it also shows Cast's own log, and sends its log
  lines to the app that cast to it.
- On phones, no seam shows between Now playing and the bar at the bottom.

## [5.2.0] - 2026-12-22

A major release: **update node-mp3stream to 7.0.0 first.** JSMusicDB now reads
the collection in its new format, `node-music.v2.json`, which only
node-mp3stream 7.0.0 and later serve. With an older server, JSMusicDB says so
and asks you to update it.

### Added

- **Play on another device**: the installed app on your phone, tablet or
  computer can play on the app on another of them, signed in to the same
  account, with node-mp3stream 8.2: Play on lists it with a phone or
  computer icon, so your phone becomes the remote for the app on your
  desktop. The app that plays shows _From Android phone_ with an × that
  takes the music over: it plays on there as its own, and the phone lets
  go. The phone scrobbles what played. Preferences › Playback › _Play on_
  turns it off, and names the device. A browser tab is left out. Plugins
  see `target.type` `jsmusicdb`.
- A Cast device can show JSMusicDB's own screen while it plays: the album
  art large, the track, its progress and the next track, in the colours of
  the art. node-mp3stream launches it with `CAST_APP_ID`.
- Listens sent to ListenBrainz carry the MusicBrainz IDs of the album and
  its artists, when the collection has them, so ListenBrainz links each
  listen to the right release and artists instead of guessing from names.
- Preferences › Library › Statistics says when the server last scanned the
  collection. _Last updated_ is now _Last loaded on this device_, and the
  summary line gives the scan date.
- **Play on**: with node-mp3stream 8 and a DLNA renderer or Cast device on
  your network (a TV, receiver or speaker), a button in the player bar and
  on Now playing plays the music there. The track moves along at its
  position, and back again. The device gets the next few tracks, so the
  music goes on while your phone is locked; when the app comes back it
  follows the device and scrobbles what played meanwhile, with the time
  each play started. The lock screen keeps its controls. While a device
  plays, the equalizer, balance and visualizers step aside: the device gets
  the music as it is. A Cast device shows the album's art with the track,
  and a DLNA device gets it too, when node-mp3stream has the art in its
  cache. Plugins can tell where the music plays with `host.player.target`
  and the `target-change` event.
- The scan progress popover in the header bar says how long the update of
  your collection will still take, such as _About 3 minutes left_, once it
  has seen how fast the scan goes. The MusicBrainz lookup and uploads show
  it too.
- _Look up MusicBrainz IDs_ in Preferences › Library: the server finds the
  MusicBrainz IDs artists and albums miss. It also does so after each scan;
  the header bar shows _Looking up MusicBrainz IDs…_ while it runs, and the
  collection can be used meanwhile.
- Albums by several artists, such as "A & B", are listed under each of them,
  on their pages and in the column browser. Albums and tracks show their
  artists as credited, such as "A feat. B".
- Album art from your server for albums without a MusicBrainz ID.
- Plugins: tracks have `artists` and `trackMbid`.

### Changed

- Play on has a cast icon, as do the devices on the network in its list;
  _This device_ is a computer, or a phone on narrow screens. On narrow
  screens Play on is in the player's menu.
- _Rescan Collection_ in the main menu takes the place of _Refresh
  Collection_: the collection now loads by itself once a scan is done.
  Rescan stays in Preferences › Library.
- Signing in needs node-mp3stream 7.0.0 or later.
- Track ids are shorter. The current playlist, and ids saved by plugins, keep
  working: they are converted to the new ids.
- Plugins load only when their `jsmusicdb` range includes 5.0.0: a plugin
  made for `^4.x` needs an update that adds `|| ^5.0`.
- On narrow screens, such as phones, the now playing page shows the previous
  and next track buttons on either side of play, instead of in its menu. The
  player bar has _Stop and close player_ in its menu, which leaves more room
  for the track's title; after an error, which has no menu, its close button
  stays.
- The playlist at the bottom of the browse page no longer shows a dashed line
  where it is cut off; the page scrolls on, so the line suggested an edge that
  isn't there.
- The app's description, shown when installing it and in app menus, says what
  it does: _Browse and play your music collection_.

### Fixed

- After the first scan of a new collection, it showed up only once the
  page was reloaded.
- An update of a plugin that was turned on could stay at _Loading…_ in
  Preferences › Plugins instead of running.
- An installed app gets the new app icon of 4.17.0 the next time it starts, and
  browser tabs show it too: the icons are at new addresses, so the old ones
  are no longer used from the cache. Chrome on the desktop asks to confirm the
  new icon; on iOS, install the app again to get it.

## [4.17.0] - 2026-12-21

### Changed

- The app starts with less to download: about 36 kB less, 12 kB after
  compression. What is not needed for the first screen loads once the app is
  ready, or when it is first used: problem reports, plugins, the equalizer,
  reading dropped files, checking for updates, the server's live updates and
  the scan progress. A waiting update is announced a few seconds after the app
  starts.
- A new app icon in the style of GNOME's: the white treble clef on a blue
  rounded square. A simpler version of it is the favicon.

### Fixed

- With _Remember playlist_ on, the app resumes the track where it was again,
  instead of from its start. This broke in 4.1.0.
- The buttons on the now playing page have tooltips, and the player's and the
  now playing page's buttons have the same names, in sentence case: _Play_ or
  _Pause_, _Love track_ or _Unlove track_, and _Shuffle_ and _Playlist_,
  which screen readers announce as on or off.
- The album art on the now playing page can be opened large, and closed
  again, with the keyboard.
- In browsers that do not say when the app is idle, such as Safari, the app's
  pages load ahead as in other browsers, instead of failing with an error.

## [4.16.0] - 2026-12-20

### Added

- Paste a playlist is back, as a plugin: an entry on the playlists page that
  makes a playlist of pasted text. One track per line, as a website, a text
  file or an M3U or PLS playlist has them, such as `Artist - Title` or
  `Title by Artist`. It shows which lines are not in your collection.
- For plugins: `host.playlistSources` adds an entry to the sidebar of the
  playlists page, with a form of its own and the playlist it makes under it.
  See [PLUGINS.md](PLUGINS.md#playlist-sources-hostplaylistsources).
- Visualizers on Now playing are plugins, so you can build your own. With more
  than one to choose from, Preferences → Appearance → Visualizer picks the one
  that shows.
- For plugins: `host.nowPlayingVisualizers` draws a visualizer, with analysers of
  what plays and frames to draw in that stop by themselves. See
  [PLUGINS.md](PLUGINS.md#visualizers-hostnowplayingvisualizers).
- VU meters as a visualizer, in the new VU meters plugin: one for the left and
  one for the right channel, modern in the accent colour or classic with a
  needle.
- Problems in the app can be followed in Grafana, together with what the server
  did. When node-mp3stream sends its telemetry to
  a collector, the app reports uncaught errors, failed and slow requests, playback
  that stalls or fails, lost event streams, and plugins that break. Each is linked
  to the request it is about. The reports go to your own server only, without
  tokens, media addresses or usage statistics, though an error can name a track
  or file. About → Troubleshooting says whether it is on. Without such a server,
  nothing is sent. This needs node-mp3stream 6.3.0.
- For plugins, so that there can be one for lyrics. All of it is described in
  [PLUGINS.md](PLUGINS.md):
  - Overlays over the art on Now playing, with a button there and on the
    player bar that shows and hides them.
  - `host.player.currentTime()` is exact. It could be a second behind.
  - A `seek` event.

### Changed

- The next track starts the moment the one before it ends, without a pause: it
  loads during the last 30 seconds of the track that plays. That should also keep
  Android from ending the browser between tracks while the screen is off.
- The spectrum and the classic LEDs moved to the new Spectrum analyser plugin.
  Now playing shows no visualisation until that or another visualizer plugin is
  installed. Who had Classic LED style on gets the LEDs back with the plugin.
- The spectrum analyser is our own, in place of audiomotion-analyzer. The
  classic LEDs are green, yellow or red by their height, without shades in
  between, and those that are off show dimly; the reflection under them is gone.
  It stops drawing while the music is paused.
- What a plugin shows over the art on Now playing, such as lyrics, is in a
  panel of the app's own: rounded, with a margin, in frosted glass. Plugins no
  longer draw a background; see [PLUGINS.md](PLUGINS.md).
- On narrow screens, Now playing and the player bar have a ⋯ menu with the
  previous and next track, love, shuffle and what plugins add. Play/pause
  stays a button, and so do the playlist's button on Now playing and the close
  button on the bar. Love and shuffle were missing from the bar there.
- The address of a plugin that is not there says why, and who can add it.

### Removed

- Listening history, with its page, _This week_ on the home page and its
  settings. It is now a plugin, so the owner of a server decides whether to
  have it. To get it back, the owner adds the
  [Listening history plugin](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/history)
  in Preferences › Plugins **and turns it on**: a new plugin starts turned
  off. It needs a node-mp3stream with plugin support. Your settings move to
  the plugin, and old addresses such as `/history/month` open it.

### Fixed

- With Browse with columns on, an album or artist you click on Home, or
  anywhere outside Browse, opens at that album or artist. While music played,
  it went to the playing album instead. The Browse tab still does.
- Errors from the server carry its error code; it was looked for in the wrong
  place.
- The buttons on the album page are evenly spaced and equally high, those of
  plugins too. On phones they go on on the next line; the last ones were cut
  off. Plugins' buttons have the same corners as the app's, and on the artist
  page and in Browse they sit closer together.
- Dropped files wait for Play, also when the player was not open yet. Then
  they started by themselves, at whichever file was read first.
- A dropped folder shows all its tracks. The playlist could keep showing only
  the first one while the rest were there.
- Dropping a folder again starts at its first track, not at the track that
  played the last time.
- What Last.fm says about you, such as your loved tracks and whether the
  playing track is one, is asked again each time. It could be up to a week
  old; a kept answer is now only used offline.
- For plugins, `host.library.match()` and `host.library.album()` answer
  `undefined` for a track or album that is not in the collection. They gave
  an empty one.

## [4.11.0] - 2026-12-19

### Added

- For plugins, so that listening history can become one. All of it is described in
  [PLUGINS.md](PLUGINS.md):
  - A page's path can be a pattern, such as `/{:period}?`: one page for
    several addresses.
  - A home panel can have a link in its heading and can hide. Its place on
    the home page stays free until the plugin has loaded.
  - `host.accounts.user()`, `host.listenbrainz.get()`,
    `host.library.match()` and fresh answers from `host.lastfm.get()`.
  - More shared styles and custom properties, and `<loading-indicator>`.
- Keyboard shortcuts for playback, for keyboards without media keys:
  Ctrl+Space plays or pauses, Ctrl+→ and Ctrl+← go to the next and previous
  track, and Ctrl+. stops. On a Mac the last three use ⌘. In a text field,
  Ctrl with an arrow still moves the cursor.
- Lists that scroll in a pane of their own (the column browser and its
  playlist, the sidebar of _Playlists_ and the playlist on _Now playing_)
  show a dashed line at the top or bottom while there is more to scroll to
  on that side, as in GNOME apps.
- When no other source has the cover of an album, the app looks for the
  cover of any edition of it (its MusicBrainz release group) on the Cover
  Art Archive and fanart.tv. This needs the MusicBrainz ID of the album.

### Changed

- While you drag files over the window, the app behind _Drop to play_ turns
  grey and blurred, as it does behind a dialog.
- The style switcher in the main menu is a row of linked buttons with a
  computer, a sun and a moon, as in GNOME apps, instead of round swatches.
- _Upload to collection_ shows each file as one closed row, with what happens
  to it in short; open it for its new name, the details that are added and the
  comparison with the file it replaces.
- The period and source switches on the listening history page are linked
  buttons too, and the chosen one stands out more in dark mode.
- The sign-in page of node-mp3stream no longer opens _What's this?_ by
  itself.
- Preferences closes when you log out of node-mp3stream, or link or unlink
  Last.fm or ListenBrainz.
- The number of recently listened tracks on the home page changes at once,
  instead of the next time the home page opens.
- Keyboard Shortcuts shows its sections in one column again, on wide screens
  too.
- The page behind every dialog turns grey and blurred, as it already did
  behind the letter list and the large album art.
- How often something was played, in the most played tracks playlist and on
  the listening history page, is a tag like _Not in collection_.
- _What's this?_ on the sign-in pages is a dialog like the others: Escape
  closes it, the keyboard focus stays in it, and on phones it fills the
  screen.

### Fixed

- A dropped album starts at its first track. It started at whichever file was
  read first, so sometimes at track 2 or 3.
- Choosing another playlist while one is still being made cancels the first,
  so it no longer keeps asking Last.fm for tracks or replaces the playlist
  you chose after it.
- _This week on the home page_ keeps its place while it loads, so _Recently
  added_ no longer jumps down when it appears.
- Answers from fanart.tv are cached for a week, like those of Last.fm and the
  Cover Art Archive. The cache rule never matched them.
- _Calculate ReplayGain_ no longer says the ReplayGain could not be saved
  when a proxy in front of the server stops waiting while the server saves
  a large album: it asks the server until it is done. When saving does
  fail, the toast says why.
- _Calculate ReplayGain_ no longer cancels an upload the server has saved
  (a `DELETE` that answered 404) when the server wrote no ReplayGain, and
  says why instead: the files have it already, which the collection does
  not show yet, or node-mp3stream is too old to write it.

## [4.10.0] - 2026-12-17

### Added

- _Calculate ReplayGain_ for an album or a track of the collection that has
  no ReplayGain, while ReplayGain is on: on the album page, in the browse
  view and in the track menu (for that track only). The app measures the
  files (ReplayGain 2.0, EBU R128) and asks before it applies the result.
  It then saves it on the server by sending the files back as their own
  replacements: the server writes only the ReplayGain they miss, and keeps
  the files as they were for 30 days. It needs an account that may upload,
  and an up-to-date node-mp3stream, whose scanner (scanner.py 2.5.2 or later)
  reads the ReplayGain of MP3 files whatever the case of its tags.
- A parametric equalizer, in Preferences › Playback › Sound › Equalizer:
  bands of any type, frequency, Q and gain, added and removed as in Easy
  Effects, with a graph of the curve and an automatic preamp. Presets can
  be imported from Equalizer APO and AutoEQ (`ParametricEQ.txt`) files, and
  exported as them.
- A balance control, in Preferences › Playback › Sound.
- Plugins can read and change the equalizer with `host.equalizer`, with the
  `equalizer:read` and `equalizer:write` permissions. The plugin
  [Loudness](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/loudness) uses it.
- Ctrl+O opens files to play and Shift+Ctrl+O a folder, as _Open Files…_
  and _Open Folder…_ in the main menu do (⌘ on a Mac).

### Changed

- Preferences follow the GNOME guidelines more closely:
  - Five pages instead of six. Accounts has the listening history and
    upcoming releases settings too. Appearance is grouped into _Layout_,
    _Now playing_ and _Home page_ (recently listened and this week).
    Library is grouped into _Collection_, _Uploads_ and _This device_.
  - The style (follow system, light or dark) is picked with three small
    swatches at the top of the main menu, as in GNOME apps, and is no
    longer in Preferences.
  - _Refresh Collection_ moved to the main menu, with a tooltip on what it
    does; Rescan stays in Library.
  - Logging out, unlinking Last.fm or ListenBrainz, clearing the album art
    cache, removing a plugin and resetting the naming scheme ask first.
  - Settings that need a wider window, such as the column browser and the
    visualisation, are greyed out with a note instead of hidden.
  - The naming scheme saves as you go: each pattern has its own apply
    button (or press Enter), and the album art switch saves at once.
  - The collection's statistics are a sub-page of Library › Collection,
    whose row shows the number of albums and tracks and when it was
    updated.
  - "Logout" is now "Log out".
- Preferences has sub-pages, as About does: Library › Uploads › _Naming
  scheme_, Library › Collection › _Statistics_ and each plugin in Plugins,
  with its own settings pages, open with their title and a back button in
  the header, in place of the tabs.
- Keyboard Shortcuts lists the keys of the seek bar and the column
  browser too. On a wide screen it shows its sections in two or three
  columns, so every shortcut fits without scrolling.
- Search opens with Ctrl+F or the search button only: typing outside a
  field no longer starts a search.

### Fixed

- The album page and the album above the playlist in the browse view show
  the collection as it is after it reloads, such as a new album gain,
  instead of the details from before.

## [4.8.0] - 2026-12-15

### Changed

- Plugins: home panels can use the shared button, boxed list and muted
  text classes, as plugin dialogs already could, and line up with the
  heading above them and the home page's own cards.

### Added

- Drop to play: drop audio files or folders on the window, or choose
  _Open Files…_ or _Open Folder…_ in the main menu, to play them without
  uploading them. A drop stops what plays and opens its playlist, ready to
  play. The installed app also opens audio files. Tags
  are read in the background, folders play in track order with their cover
  art, and files that are in your collection show its details, with the
  choice to play the collection's copy instead. What the tags miss is looked
  up on MusicBrainz. M3U and M3U8 playlists and cue sheets play too, cue
  sheets without gaps between tracks. In Chromium, a dropped playlist can
  be resumed after a restart once you allow access to the files again.
- Upload to collection: an account that may upload can save the dropped
  files the collection doesn't have on the server, from the dropped
  playlist or Now playing. The dialog shows where each file goes and which
  tags are added, and files the server has already are not sent again.
  Uploads resume after a dropped connection, and show in the header while
  they run. With ReplayGain on, albums without ReplayGain tags are measured
  first (ReplayGain 2.0, EBU R128), and get track and album gains and
  peaks. A file whose name is taken is saved next to the one there as (2).
  _Upload and overwrite everything_ uploads what is there already too:
  tracks in your collection and files the server has, each in the place of
  the file with its name; the files it overwrites are kept on the server for
  30 days.
- Replace in collection: a dropped file that is in your collection can
  take the place of the collection's copy, from its label, for one track or
  the whole album. The old file is kept on the server for 30 days.
- Preferences › Library › Naming scheme, for accounts that may upload:
  where uploaded files are saved, as foobar2000 title formatting, with a
  preview of the path.
- Cue sheets in the collection: a FLAC with a cue sheet shows as its
  tracks, and plays without gaps between them.
- Toasts can have buttons, and then stay until one is used.
- Plugins: `host.styles.layout`, with `.section` to inset a page's content
  like the app's cards.
- Plugins: `<album-art>` is part of the plugin API, to show album art the
  way the app does.

## [4.7.0] - 2026-12-14

Plugin support: a node-mp3stream server can now extend JSMusicDB for
everyone who signs in to it.

### Added

- Plugins: a node-mp3stream server can offer plugins to everyone who signs
  in to it. Plugins add pages (in the main menu under _Plugins_), panels on
  the home page and buttons on Now playing, or listen to what plays without
  showing anything. They load after the app is ready, follow installs and
  updates on the server without a reload, keep working offline, and a
  plugin that fails never takes the app down with it. Needs a node-mp3stream
  with plugin support (API spec 6.1).
- Preferences › Plugins: each plugin with its status, what it asks for, its
  settings and a switch to turn it off on this device. Accounts that may
  manage plugins also install a plugin zip, turn plugins on for everyone
  and remove them. A new plugin starts turned off.
- For plugin authors: [docs/PLUGINS.md](PLUGINS.md), two examples in
  `examples/plugins/`, `pnpm plugin:zip` and, on the dev server,
  `loadPlugin(url)` to try a plugin without uploading it.

### Changed

- The app and the site ask the Dark Reader browser extension to leave them
  alone: they have a dark style of their own.

## [4.6.0] - 2026-12-13

### Added

- Listening history: a page with what you listened to over the last week,
  month or year, or ever, from Last.fm or ListenBrainz. Open it from
  _Listening history_ next to Recently listened on the home page; the period
  is part of the address, such as `/history/month`.
  - The number of scrobbles, artists and tracks, with the change in
    scrobbles from the period before ("+12% on last week"), and your top
    artist, album and track.
  - A timeline of scrobbles per day, month or year. Point at a bar to see
    its number of scrobbles.
  - A listening clock: weekdays against hours, darker where you listened
    more; point at an hour to see its number of scrobbles. From Last.fm it is
    there for a week or a month.
  - Your top artists, albums and tracks with how often you played them.
    Those in your collection link to their page.
  - With both accounts linked, a switch picks where the history comes from.
- Preferences › Accounts › Listening history: the source, the period to open
  with, _This week on the home page_ (a panel with this week's top artist,
  top album and scrobbles: a card each to swipe through on a phone, one
  card on wider screens) and _Only your collection_.
- The column browser shows the selected album at a glance in the header of
  its tracks: the album art beside the title, and below it the year, number
  of tracks and discs, total length, file type and album gain. Point at the
  line to read all of it when the column is narrow. Click the art, or press
  Enter on it, to see it large, with the playing track below it if Preferences ›
  Appearance › Now playing in album overlay is on.
- A close button at the end of the player. It stops the music, puts the
  player away and resets the saved position, so the playlist starts at the
  beginning of its track next time. It is there even when a track fails to
  load.
- The player's album art grows into the art on Now playing when you open
  it, and back when you leave. On Now playing, clicking the art grows it
  into the large art, which shrinks back when you close it.
- A ⋯ menu at the end of every track row: start an artist radio, love or
  unlove the track on Last.fm, go to its album or its artist, and open its
  Properties. Love and Unlove show once Last.fm says whether the track is
  loved, and only when Last.fm is linked. Go to album is left out where the
  list is that album. The menu flips above its button near the bottom of
  the window.
- Toasts: a short message at the bottom of the window. Starting an artist
  radio from a track's menu says that the radio is being made, with a
  spinner, and then that it plays, or that it could not be made.
- Track rows on the album page, in playlists and in the now playing queue
  can be reached with Tab and played with Enter or Space.
- The seek bars of the player, Now playing and the album art overlay are
  sliders: drag them, or use the arrow keys (5 seconds), Page Up and Page
  Down (30 seconds), Home and End. Screen readers read the position.
- New screenshots of the track menu, and the Properties ones retaken.
- Search from anywhere: the search button in the header bar, Ctrl+F, or just
  start typing outside a field. A search field slides down over the header
  bar and the results follow as you type. Enter moves to the first result;
  clicking or tapping elsewhere tucks the field away and keeps the results.
  Escape or ✕ closes the search and takes you back to where you were. Track
  results can now be opened with the keyboard too. In the column browser,
  typing does not open the search: its columns have filters of their own.
- Filters in the column browser: a search field above the artists and
  above the albums narrows the list as you type, ignoring case and accents.
  Enter picks the first match and moves on to the next column, Escape
  clears the filter, and the arrow keys move between a filter and its list.
- A Keyboard Shortcuts window in the main menu, or with Ctrl+?, and Ctrl+,
  to open Preferences.
- A new About window with the version, links to the website, the source
  code and the issue tracker, credits, the licence, and the versions of the
  app and your server for troubleshooting.
- Every screenshot is retaken in the new layout, with new ones of search,
  the main menu, the Albums menu, a track's Properties, About and Keyboard
  Shortcuts. The README opens with a note on the new layout, and the
  website announces it in its banner and a section of its own.

### Changed

- The progress bars of the player, Now playing and the album art overlay
  update once a second, with the time next to them, and glide to each new
  position in between. A seek, and the buffered part, still move at once,
  and a new track's bar starts at the beginning instead of sliding back
  from where the last one ended.
- Track rows line up their number, title, time and menu in the middle of
  the row. The number and time are dimmed; the playing row shows a play or
  pause icon, and only its title in bold. How often a track was played is
  part of the line below the title.
- Search loads its search engine the first time you search, so the app
  starts with less code.
- Links in the view switcher and elsewhere are plain links: middle-click
  or Ctrl+click opens them in a new tab.
- The accent colour always comes from the playing track, paused or not. The
  album selected in the column browser only colours the app while nothing
  plays, and the album page's art when neither does.
- Tabs for Home, Artists, Albums and Playlists replace the side menu. On
  wide screens they sit in the middle of the header bar and the page gets
  the full width of the window; on a phone they are a bar at the bottom of
  the screen, on every page. Each tab takes you back to where you left that
  view.
- Artists, albums, letters, search results and Now playing open as pages
  on top of a view, with a back button at the top left. Alt+Left and your
  browser's Back work too. On wide screens the tabs stay in the header bar
  and these pages show their title at the top: an artist's name and number
  of albums, a letter, or what you searched for.
- Years is now part of Albums: choose "Group by name" or "Group by year"
  in the ⋯ menu at the top right of Albums. With Browse with columns on,
  wide screens have a Browse tab in place of Artists and Albums, and every
  link to an artist or album opens it in the column browser.
- The letter bar is now a setting, off by default: Preferences ›
  Appearance › Letter bar. The Letters page is gone; the jump list on
  Artists and Albums does the same. Old links to Letters and Years take you
  to the right view.
- Tracks saved by manual scrobbling are counted in Preferences › Accounts.
- The player floats above the page as a rounded card, instead of being
  attached to the bottom of the window, with larger album art on wide
  screens and the progress bar running from the album art to the end of
  the card. Pointing at the progress bar shows the time above it. Pages,
  the column browser too, now use the window's full height and scroll on
  under the player.
- While your server updates the collection, a progress ring in the accent
  colour shows at the start of the header bar, where it never pushes the
  other buttons aside; click it to see how far it is.
- On a phone, lists and the player use slightly smaller text, so more of a
  long name fits.
- A track's Properties window is tidier: the album art on top, then the
  track, audio and file details as a list. It closes with Escape, its ✕
  or a click outside it, and fills the screen on a phone.
- The header bar shows the page's title in the centre, with the artist below
  an album's name and the query below a search.
- Settings is now Preferences, a window over the page you are on instead
  of a page of its own, with tabs for Accounts, Playback, Appearance and
  Library; on a phone it fills the screen with the tabs at the bottom.
  Open a page of it straight from the new main menu (☰) at the end of the
  header bar. Old links to the settings pages
  still work. The library statistics moved to Library.
- An update waiting is marked on the menu button, and the menu then starts
  with "Restart to update". In Preferences it shows as a banner with a
  Restart button.
- Album art and artist photos now come from your own server first, when it
  has them, and only then from the online sources.

- With "Follow the playing track" on, the column browser and its playlist
  now glide to the next or previous track instead of jumping to it (unless
  your system asks for less motion).

### Removed

- Manual scrobbling, in Preferences › Accounts. It saved Last.fm scrobbles on
  the device but never sent them. It is set to come back as a plugin that can
  send them: see [its page](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/manual-scrobbling).
- Paste playlist, on the Playlists page. It is set to come back later as a
  plugin.

### Fixed

- The player's progress bar and time move every second again; in 4.5.1 they
  only moved now and then, and when you paused.
- Opening the column browser at an address, such as a bookmark or a reload,
  scrolls the artists to the selected one again.
- A large music library on a slow server loads again: the app waited only
  1.5 seconds for it.
- Tracks of 30 seconds or shorter are no longer scrobbled, as Last.fm asks.
- The lock screen and media controls show the track also when its album has
  no art.
- The album art grows into the large album art, and back when you close
  it, again: on the album page, above the playlist in the column browser,
  and from the new art in the tracks header.
- Stopping the player, with its ✕ or a stop key, no longer leaves a track
  marked as paused (or playing) in the lists, or as "Paused right now" on
  the home page.
- The playlist below the column browser could stay empty, or show the
  playlist from before, when several changes arrived at once, for example
  while a new playlist started.
- After reopening the app, the player shows the track it resumes right
  away, instead of staying empty until you click somewhere.
- Album art that scrolls back into view no longer stays faded, as it could
  on artists with many albums.
- The artist list for Artist radio shows album artists, as every other
  artist list does: "Various Artists" or "Alter Bridge" instead of the
  performer of their first track, such as "69 Eyes" or "Alter Bridge
  featuring The Parallax Orchestra". Artist radio also asks Last.fm by album
  artist, so it finds that artist's popular tracks in your collection.

## [4.4.2] - 2026-12-12

### Added

- With "Follow the playing track" on, the column browser follows the music:
  when the next track starts, it selects that track's album and scrolls the
  artist, the album and the track to the middle of their columns, so you see
  what comes next. The playlist below the columns keeps the playing track in
  the middle too.
- Screenshots of Settings › Appearance in the README.
- A style guide, [docs/STYLEGUIDE.md](STYLEGUIDE.md): how the app looks,
  moves and reads, and how to build screens that fit.
- The website highlights the column browser in its own section, with what
  it does and how to turn it on, a question in the FAQ, and a link in the
  banner and the menu.
- The screenshot script plays a track you choose, found by name with
  `--album`, `--artist` and `--track`: by default "Star of Sirrah" from
  Ayreon's _The Source_.

### Changed

- The bars follow libadwaita's colours. The header bar and the letter bar
  below it form one unit, with a shade line under the lowest of the two; the
  side menu has the sidebar colour, with its own shade line against the page.
  The player keeps its frosted glass, with the same shade line on top.
- Settings › Appearance hides what does nothing on the screen you use:
  "Browse with columns" needs a window at least 1024 pixels wide, and the
  Now playing settings for the visualisation need 768.
- On the Artists, Albums and Years pages, the artists under each letter and
  the albums under each artist or year are grouped in a rounded card, like
  the lists in Settings.
- Section headings no longer have a line under them, on every page, and
  settings group titles are in sentence case, as the new
  [style guide](STYLEGUIDE.md) asks.
- In the column browser, the column headers stand out: they have the sidebar
  colour, a shade line below and a larger title. The playing track has no
  line below it.
- The letter bar takes the colour of the header bar, with flat rounded
  letters; the letter you are on is highlighted in the accent colour. On a
  phone, the Letters page shows each letter as a card.
- Recently listened on the home page is a rounded card of rows with small
  album art, like the track lists. The heart of a loved track stays visible
  next to a long title.

### Fixed

- Accessibility of the letter bar, the Letters page, the letter and year
  popup and the large album art:
  - Every link and button shows a focus ring when you use the keyboard,
    also on the highlighted letter.
  - Screen readers hear which letter page you are on, and the large album
    art says which album it shows.
  - The seek bar below the large album art works with the keyboard: arrow
    keys move 5 seconds, Page Up and Page Down 30, Home and End go to the
    start and the end.
  - In Windows high contrast mode the current letter and the playing
    position stay visible.
- The keyboard position in the column browser shows again in the artist and
  album columns. After Enter or the right arrow key, the next column gets
  the focus once the new artist's albums or album's tracks are there, on the
  first item. In the track column the focus ring no longer flashes while you
  move through the tracks.
- The screenshot script no longer waits 8 seconds on every page while music
  plays: only requests that start after a navigation count, so the audio
  stream and scrobbles do not hold it up. A full run is much faster.

## [4.4.1] - 2026-12-12

### Added

- A column browser for wide screens: album artists, albums and tracks side by
  side, with the playlist underneath. Pick an artist to see their albums with
  album art and year, pick an album to see its tracks, and pick a track to
  play the album from that track. Browsing never changes the playlist, and
  with nothing playing it stays empty. When an album is playing, its art and
  details are shown above its tracks, including the file type and, with
  ReplayGain on, the album gain; click the art to see it large, with what is
  playing below it, just like on the album page. While an album plays, the
  browser selects it when you open it and whenever the next album starts. With
  "Dynamic accent colour" on, the selected album sets the accent colour, even
  when something else is playing; leaving the page gives it back to the
  playing track. Turn on "Browse with columns" in Settings › Appearance to add
  _Browse_ to the menu; on wide screens it then takes the place of Letters,
  Artists, Albums and Years, and the letter bar is no longer shown.
- The column browser works with the keyboard: arrow keys, Home and End, and
  type the first letters of a name to jump to it. The columns take a third of
  the window to start with: drag the divider, or use the arrow keys on it, to
  give the playlist more or less room, and the browser remembers where you
  left it. Double-click the divider to reset it.
- Screenshots of the column browser in the README and on the website.
- A domain document, [docs/DOMAIN.md](DOMAIN.md), that explains the terms the
  app and its code use.

### Changed

- The large album art, on the album page and in the column browser, has
  rounded corners all round, also while it grows from the thumbnail. What is
  playing below it is a rounded card with a shadow, so it stands out from the
  art.
- The documentation, apart from the README, is now in the `docs` folder.
- Tracks on the album page, in playlists and in the now playing playlist are
  shown in a rounded card, in the style of the rest of the app. Albums with
  more than one disc get a card per disc, also in the column browser's
  playlist.
- The Playlists page is redesigned like Settings: the playlists in a sidebar
  next to the chosen one, with its title, track count and a Refresh button
  above its tracks. Artist radio and Paste playlist use the same rows as
  Settings. On a phone, a row at the top picks the playlist.
- Choosing a letter heading on Artists or Albums, or a year on Years, opens a
  small popup to jump to another letter or year, instead of covering the page.
  The page behind it is blurred while it is open, like behind the menu, and
  the keyboard stays inside it. The letter or year you came from is
  highlighted, and the popup grows to use the room the window has. On a phone
  it opens from the bottom of the screen, within reach of your thumb, with
  more room between the buttons on touch screens.

## [4.3.1] - 2026-12-11

### Added

- ListenBrainz is now part of the sign-in flow, after node-mp3stream and
  Last.fm. Add your ListenBrainz user token to send the tracks you play to
  ListenBrainz, show what you are playing now, add tracks you love as loved
  recordings and get your Weekly Jams as a playlist. The token is checked with
  ListenBrainz before it is saved. You can skip this step.
- Link or unlink ListenBrainz from Settings › Accounts, just like Last.fm. The
  linked ListenBrainz username is shown there.
- A link to the public website from the node-mp3stream sign-in page and its
  "What's this?" dialog.

### Changed

- Signing in, skipping a step, unlinking an account or signing out no longer
  reloads the app. After signing in to node-mp3stream, your collection loads
  in place. The home page, playlists and settings update right away when you
  link or unlink Last.fm or ListenBrainz.
- The settings page has been redesigned. It is split into pages: Accounts,
  Playback, Appearance, Library and About.
- The ListenBrainz token field has moved from the Scrobbling settings to the
  sign-in flow and Settings › Accounts.
- The node-mp3stream, Last.fm and ListenBrainz sign-in pages now share one
  design and behave the same way.
- Updated dependencies, including Node.js 26.15 and pnpm 12.29.

### Fixed

- Scan progress in the header now connects as soon as you sign in to
  node-mp3stream and stops when you sign out.
- Error messages on the sign-in pages no longer show technical details when
  something unexpected goes wrong.
- A typo in the Last.fm "What's this?" dialog.

## [4.3.0] - 2026-12-08

### Added

- A public website for JSMusicDB.
- Screenshots of the sign-in pages in the README and the app manifest.
- The app checks for updates when you open the settings page.

### Changed

- The audio analyser is hidden on narrow screens.
- Inline icons and a tweaked height for the visualisation.
- Smaller animation tweaks.

### Fixed

- Form fields that were missing their `name` attribute.

## [4.2.1] - 2026-12-07

### Added

- A notice when a new version of the app is available, with automatic updates.
- Your ListenBrainz Weekly Jams as a playlist, when a ListenBrainz token is
  set.

### Changed

- _Recently listened_ on the home page also works with only a ListenBrainz
  token; Last.fm is used when it is linked.
- The list is cached per account and shows at once. A track appears as soon as
  it is scrobbled, and is confirmed with Last.fm or ListenBrainz a few seconds
  later.
- Instead of asking Last.fm every 9 seconds, the list is refreshed after a
  scrobble, when the app comes back to the foreground, and once a minute while
  it is visible.
- _New releases_ from the RSS feed show as soon as the feed loads and disappear
  when the feed is cleared.
- The app loads faster.
- Smoother colour transitions.
- Animations and loading use Lit's own motion and task libraries.
- Smaller, optimised CSS.

### Fixed

- The album art in the player is always exactly 75 × 75 pixels.
- Artists with a dash in their name, such as Static-X, are matched in the
  release feed, and only `http(s)` links from the feed are used.

## [4.1.3] - 2026-12-05

### Added

- The current playlist shows disc numbers when it is an album with more than
  one disc.
- Playlists show how many tracks they have.
- Set the length of generated playlists in the settings.

### Changed

- The new seek bar is used in all views, and reacts on hover.
- All radio-style playlists are generated the same way.
- When nothing is playing, the accent colour follows the album you are
  looking at.
- Theme changes no longer animate.

### Fixed

- The small album header was wrong after skipping to the next track.

## [4.1.2] - 2026-12-03

### Added

- Sticky headers in long lists.

### Changed

- Improved swiping.
- Rounded corners on more images.
- Internal clean-up: the code is now fully type-safe and relies more on
  built-in browser features.
- App state is shared with Lit context and browser events instead of a custom
  event bus.
- A new heart icon for loved tracks, and tweaks to the header, controls and
  player layout.
- Album art from Cloudinary is optimised for the size it is shown at.
- Added `ai-catalog.json` and `llm.txt` to describe the service to AI agents.

### Fixed

- More than one track could be shown as playing.
- An error while copying data after a failed request.

## [4.0.1] - 2026-12-02

### Changed

- JSMusicDB now talks to node-mp3stream through its OpenAPI client, with
  automatic token refresh. **This needs a node-mp3stream version that
  supports token refresh.**
- Library scan progress is shown in the header.
- Live updates from node-mp3stream reconnect when the connection drops.
- Playback recovers when a stream stalls.
- Artist look-ups on MusicBrainz are retried when they fail.
- A Content Security Policy is set for production builds.
- Style tweaks to the album details, now playing, playlists and controls.

## 3.x

The 3.x releases are grouped by minor version. Each entry covers its patch
releases too, and links to the full list of changes.

### Fixed

- Playback recovers better when a stream stalls.

## [3.58] - 2026-11-21

### Changed

- General performance improvements and less complex code.
- Better album art requests and caching.
- The client version is sent along with track data.
- Layout tweaks to the header and side navigation.

## [3.57] - 2026-11-02

### Added

- Scrobbling to ListenBrainz.
- Love and unlove tracks on ListenBrainz (3.57.1).
- Time and a close button on the now-playing screen.
- A playing indicator.

## [3.56] - 2026-09-09

### Added

- Play/pause and a progress bar in the now-playing overlay of the album view.

### Changed

- The system accent colour is no longer used.

## [3.55] - 2026-08-21

### Added

- An option to show what is playing in the album art dialog.

## [3.54] - 2025-08-19

### Added

- Paste a playlist as JSON to import it.

### Changed

- New styles for forms, sign-in, playlists and the side navigation.
- Playlist tracks render without the virtual scroller.
- Faster loading of images from Last.fm and Cloudinary.

### Fixed

- Adding a track to a playlist could fail.
- Track info for albums without artist data.
- The artist name in image descriptions.

## [3.53] - 2025-03-24

### Added

- A track info dialog with album art and stream details, such as bitrate and
  channels.

## [3.52] - 2025-03-21

### Added

- The system accent colour is used when available.

## [3.51] - 2025-02-01

### Added

- A setting for how many recently listened tracks are shown.

## [3.50] - 2024-06-17

### Changed

- The now-playing screen shows album art at full size, and opens it in a
  dialog.
- Deezer is the preferred source for album art.
- The release feed retries when it hits a rate limit.
- Dialogs animate, and the background turns grey while a dialog or the side
  menu is open.
- Animations for album details, the letter navigation and album tracks.
- Better layout on large screens.
- The Fira Sans font is no longer used.

### Fixed

- A missing heading in the album details, and a small resize issue.

## [3.49] - 2024-06-17

### Added

- Click the album art in the album details to see a large version.

## [3.48] - 2024-06-14

### Added

- Track details and progress are shown in the system media controls.

## [3.47] - 2024-06-11

### Added

- An option to turn off window title updates.

### Changed

- The service worker uses Workbox and tells the app when your music
  collection has changed.

## [3.46] - 2024-02-02

### Added

- Swipe on the now-playing screen to go to the previous or next track.
- Relative dates, such as "yesterday".
- More album art sources: MusicBrainz IDs from your collection, the Cover Art
  Archive, Fanart.tv and Deezer, which replaces TheAudioDB.
- Titles on the player controls.

## [3.45] - 2024-01-18

### Added

- Default album art for dark mode, with a toggle.
- Progress is shown while playlists load.

### Changed

- A gradient title, and a hover colour in the side menu.

### Fixed

- Sorting albums without a year.

## [3.44] - 2023-12-28

### Changed

- Small layout tweaks to the home page and buttons.

## [3.43] - 2023-12-15

### Added

- Swipe to open and close the menu.

## [3.42] - 2023-11-03

### Changed

- The theme colour of the app follows the album art.
- Page changes use view transitions.
- Faster loading thanks to preloading.

### Fixed

- A sign-in bug and error handling in the player.

## [3.41] - 2023-11-03

### Changed

- Colours use CSS relative colours.
- Album and artist panels are separate components.

## [3.40] - 2023-10-31

### Changed

- Clearer hover and active states for cards.

### Removed

- The language switch.

## [3.39] - 2023-09-28

### Changed

- The current track is easier to spot in lists that are not an album.
- A smoother progress bar.
- Updated to Lit 3.

## [3.38] - 2023-08-28

### Added

- An LED-style visualisation.

### Changed

- Better, fuzzy matching of tracks on Last.fm.
- The visualisation runs at no more than 60 frames per second.
- Tweaks for mobile.

## [3.37] - 2023-08-17

### Changed

- A new audio visualisation.
- CSS scroll-driven animations.
- Pages scroll to the top when you navigate.

## [3.36] - 2023-07-25

### Added

- An option to show the album of the playing track.

## [3.35] - 2023-06-16

### Added

- View transitions between pages.

### Changed

- "CD" instead of "disc", hover effects on album art and more readable card
  text.

### Fixed

- Searching with more than one word.

## [3.34] - 2023-06-12

### Changed

- A first, simple view transition, which 3.34.2 took back out.

## [3.33] - 2023-05-09

### Changed

- Updated themes.
- The track playing now is taken from the app itself instead of Last.fm.

### Fixed

- Last.fm sign-in timeouts, and recently played tracks after a change.

## [3.32] - 2023-03-25

### Changed

- The Fira Sans font is back.
- A background that follows the album art.

## [3.31] - 2023-03-11

### Changed

- Player tweaks.

## [3.30] - 2023-02-26

### Added

- An indicator for the active playlist.

### Changed

- A new router.
- Tweaks to the header, the mini player and the now-playing backdrop.
- Recently listened tracks load faster and look sharper.

## [3.29] - 2023-02-24

### Changed

- Images load only when they come into view.

## [3.28] - 2023-02-20

### Added

- Loved tracks are marked in recently played.

### Removed

- Endless scrolling, because of a memory leak.

## [3.26] - 2023-02-08

### Added

- Translations, with a language switch.

### Changed

- A rewritten service worker.

### Fixed

- The language selector, and a double reload.

## [3.25] - 2023-01-31

### Changed

- Updated navigation shortcuts and a simpler service worker.

### Fixed

- A sanitisation issue.

## [3.24] - 2022-12-22

### Added

- Live library updates from node-mp3stream (server-sent events), with an
  indicator in the settings.
- node-mp3stream as a source of album art.
- App shortcuts, including one to the settings.

### Fixed

- The server address is kept after signing out.

## [3.23] - 2022-09-27

### Added

- Support for the Window Controls Overlay of installed apps.
- Drag support.

### Changed

- A smoother visualisation.
- The window title only updates while the app is visible.

### Fixed

- Times shown as "00:60".

## [3.22] - 2022-09-12

### Added

- New releases from an RSS feed, set in the settings.
- New releases on the artist page.

## [3.21] - 2022-08-02

### Added

- Radio based on your preferences.

### Changed

- Scroll animations in CSS.
- Face detection to crop artist art.
- Recently listened tracks are cached.
- Slow requests time out.
- The app is built with Vite.

### Fixed

- Track highlighting in playlists, radio generation and scrolling.

## [3.20] - 2022-08-02

### Added

- The disc number in the player, for albums with more than one disc.

## [3.19] - 2022-07-08

### Added

- An error state.

### Fixed

- The bottom panel on the now-playing screen.

## [3.18] - 2022-06-16

### Changed

- An updated responsive layout, and a text background that follows the album
  art.

## [3.17] - 2022-06-04

### Changed

- Album art is resized as well as optimised.
- Album art is cached in IndexedDB and shared between views.

### Fixed

- A reload bug and the spinner position.

## [3.16] - 2022-05-26

### Added

- Fallback images for dark mode.

## [3.15] - 2021-12-20

### Added

- node-mp3stream as a media provider.
- MusicBrainz as a fallback when Last.fm has no MusicBrainz ID.

### Changed

- Selected text uses the theme colours.
- Better use of large screens and large album art.

### Fixed

- Server addresses with a port, and the highlight colour in the player.

## [3.14] - 2021-11-05

### Changed

- A new router.

### Fixed

- Recently played, current-track tracking in playlists, empty radio and artist
  look-up.
- `/version` and `/public-key` are no longer cached.

## [3.13] - 2021-10-28

### Changed

- An updated settings screen and a bit of transparency on mobile.
- The navigation stays active in a single playlist.

## [3.12] - 2021-10-13

### Added

- The window title shows the playing track.

### Changed

- Updated to Lit 2.

### Fixed

- The scroll position of long lists, and a memory leak.

## [3.11] - 2021-09-20

### Added

- Queue an album.

## [3.10] - 2021-08-23

### Changed

- An updated settings page with native inputs, showing the node-mp3stream
  version.

## [3.9] - 2021-08-11

### Added

- A refresh button for playlists.

## [3.8] - 2021-08-09

### Added

- Each playlist has its own URL.

## [3.7] - 2021-07-26

### Added

- The "Most played" playlist.

### Fixed

- Dialog text colour in dark mode.

## [3.6] - 2021-04-17

### Added

- A paused indicator.

### Changed

- Blurred backgrounds and tabular numbers.

### Fixed

- Duplicate tracks in a playlist, the next track of a new playlist and
  playlists based on your preferences.

## [3.5] - 2021-03-30

### Added

- ReplayGain, from track or album gain, with a toggle on the album view.

## [3.4] - 2021-03-08

### Changed

- The now-playing peek shows the album.
- Pull-to-refresh is turned off, and times use a monospace font.

### Fixed

- Clicking radio buttons.

## [3.3] - 2021-02-25

### Added

- Refresh the current collection.

### Fixed

- Headers for album artists, albums with year 0 and album art that fails to
  load.

## [3.2] - 2021-02-24

### Added

- Clear the image cache.

### Changed

- Album art is resized to squares, in more sizes.

### Fixed

- Errors for album art that cannot be found.

## [3.1] - 2021-02-14

### Added

- A HQ indicator in the album view.
- Background colours for the letters.

### Changed

- Album art is converted to an optimised file format.

## [3.0] - 2021-01-28

### Added

- JSMusicDB 3: rebuilt from scratch with web components and Lit.
- A theme that follows the system's light or dark mode.
- Disconnect from node-mp3stream.
- An option to turn off the dynamic accent colour (3.0.2).

### Changed

- Interface settings take effect immediately.
- The app loads even when the music file is missing.

### Fixed

- The now-playing layering, header overflow and text position.

[Unreleased]: https://github.com/lucienimmink/JSMusicDB/compare/v5.15.1...HEAD
[5.15.1]: https://github.com/lucienimmink/JSMusicDB/compare/v5.15.0...v5.15.1
[5.15.0]: https://github.com/lucienimmink/JSMusicDB/compare/v5.14.2...v5.15.0
[5.14.2]: https://github.com/lucienimmink/JSMusicDB/compare/v5.14.1...v5.14.2
[5.14.1]: https://github.com/lucienimmink/JSMusicDB/compare/v5.14.0...v5.14.1
[5.14.0]: https://github.com/lucienimmink/JSMusicDB/compare/v5.13.2...v5.14.0
[5.13.2]: https://github.com/lucienimmink/JSMusicDB/compare/v5.13.1...v5.13.2
[5.13.1]: https://github.com/lucienimmink/JSMusicDB/compare/v5.13.0...v5.13.1
[5.13.0]: https://github.com/lucienimmink/JSMusicDB/compare/v5.12.1...v5.13.0
[5.12.1]: https://github.com/lucienimmink/JSMusicDB/compare/v5.12.0...v5.12.1
[5.12.0]: https://github.com/lucienimmink/JSMusicDB/compare/v5.11.10...v5.12.0
[5.11.10]: https://github.com/lucienimmink/JSMusicDB/compare/v5.11.9...v5.11.10
[5.11.9]: https://github.com/lucienimmink/JSMusicDB/compare/v5.11.8...v5.11.9
[5.11.8]: https://github.com/lucienimmink/JSMusicDB/compare/v5.11.7...v5.11.8
[5.11.7]: https://github.com/lucienimmink/JSMusicDB/compare/v5.11.6...v5.11.7
[5.11.6]: https://github.com/lucienimmink/JSMusicDB/compare/v5.11.5...v5.11.6
[5.11.5]: https://github.com/lucienimmink/JSMusicDB/compare/v5.11.4...v5.11.5
[5.11.4]: https://github.com/lucienimmink/JSMusicDB/compare/v5.11.3...v5.11.4
[5.11.3]: https://github.com/lucienimmink/JSMusicDB/compare/v5.11.2...v5.11.3
[5.11.2]: https://github.com/lucienimmink/JSMusicDB/compare/v5.11.1...v5.11.2
[5.11.1]: https://github.com/lucienimmink/JSMusicDB/compare/v5.11.0...v5.11.1
[5.11.0]: https://github.com/lucienimmink/JSMusicDB/compare/v5.10.2...v5.11.0
[5.10.2]: https://github.com/lucienimmink/JSMusicDB/compare/v5.10.1...v5.10.2
[5.10.1]: https://github.com/lucienimmink/JSMusicDB/compare/v5.9.0...v5.10.1
[5.9.0]: https://github.com/lucienimmink/JSMusicDB/compare/v5.5.10...v5.9.0
[5.5.10]: https://github.com/lucienimmink/JSMusicDB/compare/v5.5.7...v5.5.10
[5.5.7]: https://github.com/lucienimmink/JSMusicDB/compare/v5.5.1...v5.5.7
[5.5.1]: https://github.com/lucienimmink/JSMusicDB/compare/v5.2.0...v5.5.1
[5.2.0]: https://github.com/lucienimmink/JSMusicDB/compare/v4.17.0...v5.2.0
[4.17.0]: https://github.com/lucienimmink/JSMusicDB/compare/v4.16.0...v4.17.0
[4.16.0]: https://github.com/lucienimmink/JSMusicDB/compare/v4.11.0...v4.16.0
[4.11.0]: https://github.com/lucienimmink/JSMusicDB/compare/v4.10.0...v4.11.0
[4.10.0]: https://github.com/lucienimmink/JSMusicDB/compare/v4.8.1...v4.10.0
[4.8.0]: https://github.com/lucienimmink/JSMusicDB/compare/v4.7.0...v4.8.0
[4.7.0]: https://github.com/lucienimmink/JSMusicDB/compare/v4.6.0...v4.7.0
[4.6.0]: https://github.com/lucienimmink/JSMusicDB/compare/e5df8295...v4.6.0
[4.4.2]: https://github.com/lucienimmink/JSMusicDB/compare/v4.4.1...e5df8295
[4.4.1]: https://github.com/lucienimmink/JSMusicDB/compare/v4.3.1...v4.4.1
[4.3.1]: https://github.com/lucienimmink/JSMusicDB/compare/v4.3.0...v4.3.1
[4.3.0]: https://github.com/lucienimmink/JSMusicDB/compare/v4.2.1...v4.3.0
[4.2.1]: https://github.com/lucienimmink/JSMusicDB/compare/v4.1.3...v4.2.1
[4.1.3]: https://github.com/lucienimmink/JSMusicDB/compare/v4.1.2...v4.1.3
[4.1.2]: https://github.com/lucienimmink/JSMusicDB/compare/v4.0.1...v4.1.2
[4.0.1]: https://github.com/lucienimmink/JSMusicDB/compare/v3.58.0...v4.0.1
[3.58]: https://github.com/lucienimmink/JSMusicDB/compare/v3.57.1...v3.58.0
[3.57]: https://github.com/lucienimmink/JSMusicDB/compare/v3.56.0...v3.57.1
[3.56]: https://github.com/lucienimmink/JSMusicDB/compare/v3.55.1...v3.56.0
[3.55]: https://github.com/lucienimmink/JSMusicDB/compare/v3.54.8...v3.55.1
[3.54]: https://github.com/lucienimmink/JSMusicDB/compare/v3.53.8...v3.54.8
[3.53]: https://github.com/lucienimmink/JSMusicDB/compare/v3.52.0...v3.53.8
[3.52]: https://github.com/lucienimmink/JSMusicDB/compare/v3.51.3...v3.52.0
[3.51]: https://github.com/lucienimmink/JSMusicDB/compare/v3.50.23...v3.51.3
[3.50]: https://github.com/lucienimmink/JSMusicDB/compare/v3.50.0...v3.50.23
[3.49]: https://github.com/lucienimmink/JSMusicDB/compare/v3.48.0...v3.50.0
[3.48]: https://github.com/lucienimmink/JSMusicDB/compare/v3.47.2...v3.48.0
[3.47]: https://github.com/lucienimmink/JSMusicDB/compare/v3.46.15...v3.48.0
[3.46]: https://github.com/lucienimmink/JSMusicDB/compare/v3.45.3...v3.46.15
[3.45]: https://github.com/lucienimmink/JSMusicDB/compare/v3.44.0...v3.45.3
[3.44]: https://github.com/lucienimmink/JSMusicDB/compare/v3.43.0...v3.44.0
[3.43]: https://github.com/lucienimmink/JSMusicDB/compare/v3.42.3...v3.43.0
[3.42]: https://github.com/lucienimmink/JSMusicDB/compare/v3.42.0...v3.42.3
[3.41]: https://github.com/lucienimmink/JSMusicDB/compare/v3.40.0...v3.42.0
[3.40]: https://github.com/lucienimmink/JSMusicDB/compare/v3.39.1...v3.40.0
[3.39]: https://github.com/lucienimmink/JSMusicDB/compare/v3.38.2...v3.39.1
[3.38]: https://github.com/lucienimmink/JSMusicDB/compare/v3.37.0...v3.38.2
[3.37]: https://github.com/lucienimmink/JSMusicDB/compare/v3.36.0...v3.37.0
[3.36]: https://github.com/lucienimmink/JSMusicDB/compare/v3.35.3...v3.36.0
[3.35]: https://github.com/lucienimmink/JSMusicDB/compare/v3.34.2...v3.35.3
[3.34]: https://github.com/lucienimmink/JSMusicDB/compare/v3.33.6...v3.34.2
[3.33]: https://github.com/lucienimmink/JSMusicDB/compare/v3.32.12...v3.33.6
[3.32]: https://github.com/lucienimmink/JSMusicDB/compare/v3.31.5...v3.32.12
[3.31]: https://github.com/lucienimmink/JSMusicDB/compare/v3.31.0...v3.31.5
[3.30]: https://github.com/lucienimmink/JSMusicDB/compare/v3.29.2...v3.31.0
[3.29]: https://github.com/lucienimmink/JSMusicDB/compare/v3.28.1...v3.29.2
[3.28]: https://github.com/lucienimmink/JSMusicDB/compare/v3.26.14...v3.28.1
[3.26]: https://github.com/lucienimmink/JSMusicDB/compare/v3.25.4...v3.26.14
[3.25]: https://github.com/lucienimmink/JSMusicDB/compare/v3.24.19...v3.25.4
[3.24]: https://github.com/lucienimmink/JSMusicDB/compare/v3.23.24...v3.24.19
[3.23]: https://github.com/lucienimmink/JSMusicDB/compare/v3.23.1...v3.23.24
[3.22]: https://github.com/lucienimmink/JSMusicDB/compare/v3.21.16...v3.23.1
[3.21]: https://github.com/lucienimmink/JSMusicDB/compare/v3.21.1...v3.21.16
[3.20]: https://github.com/lucienimmink/JSMusicDB/compare/v3.19.9...v3.21.1
[3.19]: https://github.com/lucienimmink/JSMusicDB/compare/v3.18.5...v3.19.9
[3.18]: https://github.com/lucienimmink/JSMusicDB/compare/v3.17.14...v3.18.5
[3.17]: https://github.com/lucienimmink/JSMusicDB/compare/v3.17.3...v3.17.14
[3.16]: https://github.com/lucienimmink/JSMusicDB/compare/v3.15.28...v3.17.3
[3.15]: https://github.com/lucienimmink/JSMusicDB/compare/v3.14.15...v3.15.28
[3.14]: https://github.com/lucienimmink/JSMusicDB/compare/v3.13.1...v3.14.15
[3.13]: https://github.com/lucienimmink/JSMusicDB/compare/v3.13.0...v3.13.1
[3.12]: https://github.com/lucienimmink/JSMusicDB/compare/v3.11.1...v3.13.0
[3.11]: https://github.com/lucienimmink/JSMusicDB/compare/v3.10.7...v3.11.1
[3.10]: https://github.com/lucienimmink/JSMusicDB/compare/v3.10.0...v3.10.7
[3.9]: https://github.com/lucienimmink/JSMusicDB/compare/v3.8.1...v3.10.0
[3.8]: https://github.com/lucienimmink/JSMusicDB/compare/v3.8.0...v3.8.1
[3.7]: https://github.com/lucienimmink/JSMusicDB/compare/v3.6.18...v3.8.0
[3.6]: https://github.com/lucienimmink/JSMusicDB/compare/v3.5.3...v3.6.18
[3.5]: https://github.com/lucienimmink/JSMusicDB/compare/v3.4.7...v3.5.3
[3.4]: https://github.com/lucienimmink/JSMusicDB/compare/v3.3.6...v3.4.7
[3.3]: https://github.com/lucienimmink/JSMusicDB/compare/v3.2.4...v3.3.6
[3.2]: https://github.com/lucienimmink/JSMusicDB/compare/v3.1.3...v3.2.4
[3.1]: https://github.com/lucienimmink/JSMusicDB/compare/v3.1.0...v3.1.3
[3.0]: https://github.com/lucienimmink/JSMusicDB/compare/v3.0.1-rc.0...v3.1.0
