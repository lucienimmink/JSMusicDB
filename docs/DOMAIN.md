# JSMusicDB domain language

The words this project uses for its own concepts, what each one means, and
where to find it in the code. Use these terms in code, issues, commit messages
and UI text, so that everyone means the same thing by them.

The first section explains the terms that come up most. The sections after it
are a reference, grouped by area.

## The most used terms

### Collection

All the music on one node-mp3stream server, as JSMusicDB knows it. The server
scans its music folder and publishes the result as one JSON file,
`/data/node-music.v2.json` (format 2, written by scanner.py 3; node-mp3stream
7.0.0 or later). The app downloads that file after sign-in, with its access
token, and builds the
collection from it in memory. A server too old to have it gets a page asking
to update node-mp3stream. It is never edited from the app: to change
it, change the files on the server and run a **rescan**.

In code, the collection is a `MusicDBCore` from `@addasoft/musicdbcore`, typed
as `MusicDB` and loaded by [`src/components/musicdb/index.ts`](../src/components/musicdb/index.ts).
Most code reaches it with `await musicdb`. "Library" means the same thing; the
service that announces changes to it is the `LibraryService`.

### Letter, artist, album, track and year

The collection is a tree: **letters** contain **artists**, artists contain
**albums**, and albums contain **tracks**. **Years** group the same albums by
release year.

- A **letter** is the first letter of an artist's sort name. Names starting
  with a digit go under `#`.
- An **artist** is an album artist (see below), with their albums.
- An **album** has a name, a year, a file **type** and an **album gain**, and
  its tracks grouped by **disc**.
- A **track** is one audio file, or one part of it for a cue sheet, with a
  title, **credit**, disc and track number, duration, type and **track
  gain**. Its id is 16 hex characters; ids saved before format 2 (base64)
  are converted where they are looked up.

Pages follow the same tree: `/letter/:letter`, then
`/letter/:letter/artist/:artist`, then `…/album/:album`.

### Album artist and track artist

Albums and tracks have artists, and a **credit**: the artists as shown.

- The **album artists** are who the album is filed under (`album.artists`),
  for example "Various Artists" for a compilation. An album of several album
  artists ("A & B", its `album.credit`) is listed under each of them; its
  pages and links use the first, `album.artist`.
- The **track artists** perform one track (`track.artists`); `track.credit`
  shows them, such as "A feat. B", and is the album's credit when the track
  has none of its own.

Text shows the credit; links go to `album.artist`. When the artists of a
track differ from the album's, the album is a **collection**
(`album.isCollection`) and its track rows show the track credit. Browsing,
sorting and letters always use the album artists.

### Playlist and current playlist

A **playlist** is an ordered list of tracks with a name and a **type**, such
as `album`, `random` or `playlist` (see [Playlists](#playlists)). The **current
playlist** is the one the player is working through. It is saved, with the
position in it, so the app can resume it after a restart.

Playing something always replaces the current playlist. Browsing never
changes it. The code is in [`src/utils/player.ts`](../src/utils/player.ts).

### Now playing

The track the player is on, and the full-screen page that shows it
(`/playing`). That page has large album art, a **visualiser** and the
playback controls. The small card floating above the page is the
**player**.

### Scrobble

To report a played track to Last.fm or ListenBrainz, so it shows up in the
user's listening history there. A track counts as played after half its
length or four minutes, whichever comes first. A scrobble or a heart that a
service does not take waits on the device, and is sent once the service answers
again. **Manual scrobbling**, which
saved Last.fm scrobbles to send later, is now a
[plugin](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/manual-scrobbling).

### Accounts

JSMusicDB has three accounts, which the user sets up in this order during
**sign-in**:

1. **node-mp3stream** (required): the server with the music.
2. **Last.fm** (optional): scrobbling, loving tracks,
   recently listened tracks, and plugins such as Radio.
3. **ListenBrainz** (optional): scrobbling, loving tracks and
   recently listened tracks.

The user can **skip** an optional account. **Linking** connects one,
**unlinking** disconnects it (Preferences › Accounts), and **logout** signs out
of node-mp3stream. Any of these is an **account change**, which updates the
app without a page reload.

### Album art

The cover image of an album, or the photo of an artist. JSMusicDB looks it up
on the server first, then online, asking several providers at once and
taking the first image. When none has the cover of an album, it looks for the
cover of any edition of it, by **release group**. See
[Album art](#album-art-1).

### Accent colour

The highlight colour of the interface. With **dynamic accent colour** on, it
is taken from the album art of the playing track, paused or not. While
nothing plays, the browse page takes it from the selected album, and the
album page from its album. The code is in
[`src/utils/colour.ts`](../src/utils/colour.ts).

### Browse

The column browser at `/browse`: album artists, albums and tracks side by
side, with the current playlist underneath. It is only on wide screens.
With **Browse with columns** on, in Preferences › Appearance, it is the
**Browse** view, in place of Artists and Albums. The artists and albums
columns each have a **filter**, a search field that narrows the list as you
type; typing elsewhere on the page does not open the search. In place of a
filter, the tracks column's header shows the selected album at a glance: its
art, year, tracks, length, type and album gain. The code is in
[`src/components/browse/`](../src/components/browse/).

## The system

| Term                          | Meaning                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **JSMusicDB**                 | This web app. It plays music, but stores none: the music stays on the server.                                                                                                                                                                                                                                                              |
| **node-mp3stream**            | The server that JSMusicDB plays from. It runs at home on a computer or NAS, scans the music folder and streams the files. Its API is described by an OpenAPI spec in [`api-spec/`](../api-spec/).                                                                                                                                          |
| **Server**                    | The address of the user's node-mp3stream, entered at sign-in.                                                                                                                                                                                                                                                                              |
| **Stream**                    | The audio of one track, fetched from the server while it plays. Recovering from a **stalled** stream (no data for 15 seconds) is automatic, up to twice per track.                                                                                                                                                                         |
| **Scan** / **rescan**         | The server reading the music folder and rebuilding the collection file, then looking up missing MusicBrainz IDs. **Rescan** in Preferences › Library asks for one; **scan progress** shows as a progress ring in the header bar while it runs, with the details in its popover. Its status is `scanning`, then `looking-up`, then `ready`. |
| **Lookup**                    | The scanner looking up missing MusicBrainz IDs for artists and albums (status `looking-up`), after each scan or on its own with **Look up MusicBrainz IDs** in Preferences › Library (`POST /lookup`). The collection is already written and usable while it runs; when it ends the file is rewritten and the app reloads it.              |
| **Last parsed**               | When the app last loaded the collection file, shown in Preferences › Library.                                                                                                                                                                                                                                                              |
| **SSE**                       | Server-sent events: the live connection over which node-mp3stream announces scan progress and playback events. See [SSE.md](SSE.md).                                                                                                                                                                                                       |
| **JWT** / **token**           | The access token node-mp3stream gives after sign-in, sent with every request. It is renewed with a refresh token; when renewal fails, the session has **expired** and the user signs in again.                                                                                                                                             |
| **Last.fm**                   | An online service for listening history. JSMusicDB uses it for scrobbling, loving tracks, top artists, similar artists and album art. Plugins make playlists of your loved and most played tracks.                                                                                                                                         |
| **ListenBrainz**              | An open alternative to Last.fm. JSMusicDB uses it for scrobbling and recently listened tracks. A plugin plays your Weekly Jams. It is linked with a user token.                                                                                                                                                                            |
| **MusicBrainz ID** / **mbid** | The ID of an artist or album in the MusicBrainz database, read from the file tags. It makes album art lookups exact. For an album it is the ID of the release: one edition of it.                                                                                                                                                          |

## The collection

| Term                         | Meaning                                                                                                                                        |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Collection** / **library** | See [Collection](#collection).                                                                                                                 |
| **Letter**                   | A group of artists by the first letter of their sort name. `#` holds names starting with a digit.                                              |
| **Artist**                   | An album artist and their albums.                                                                                                              |
| **Album artist**             | Who an album is filed under. See [Album artist and track artist](#album-artist-and-track-artist).                                              |
| **Track artist**             | Who performs one track.                                                                                                                        |
| **Collection** (album)       | A compilation, or an album with tracks by other artists than its own. `album.isCollection`. Not to be confused with the collection as a whole. |
| **Sort name**                | The name used for sorting and letters: upper case, without a leading "The " or "A ". So "The Cure" sorts as "CURE", under C.                   |
| **Escaped name**             | The sort name made safe for a URL. It is the key in routes and in `musicdb.artists`.                                                           |
| **Album**                    | A release by an artist, with its tracks.                                                                                                       |
| **Disc**                     | One disc of a multi-disc album. Albums with more than one disc show a heading per disc.                                                        |
| **Track**                    | One audio file.                                                                                                                                |
| **Year**                     | The release year of an album. The Albums view can group albums by it ("Group by year").                                                        |
| **Type**                     | The file format, such as `mp3`, `flac` or `mp4`.                                                                                               |
| **HQ** / **hi-res**          | High-quality files (`flac` or `mp4`), marked with the HQ icon on the album page.                                                               |
| **Recently added**           | The albums most recently added to the collection, on the home page.                                                                            |

## Playback

| Term                            | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Player**                      | The card floating above the page, and the `<lit-player>` element behind it: the current playlist, shuffle, choosing the next track, scrobbling and the **Media Session**. It plays through an **output**. It is only there while something is playing (**active**); its close button stops playback and resets the saved **position**.                                                                                                                                                                                                                                                                                                                 |
| **Now playing**                 | The playing track, and the full-screen `/playing` page.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Current track**               | The track the player is on, playing or paused.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **Position**                    | How far into the current track playback is.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Shuffle**                     | Playing the current playlist in a random order. The order is saved with the playlist.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Loved**                       | A track marked as a favourite on Last.fm, with the heart on the now playing page, in the player bar or in the menu of a track.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **ReplayGain**                  | Evening out loudness between tracks. For an album playlist the player uses the **album gain**, so the album keeps its own dynamics; otherwise each track's **track gain**. Untagged files are turned down by 11 dB.                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Album gain** / **track gain** | The loudness correction, in dB, stored in the file tags for the whole album or one track.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **Continuous playback**         | When the current playlist ends, starting a new one of the same type: the next album, more random tracks, or what a plugin picks, such as more radio. Called `continues` in the settings.                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Remember playlist**           | Saving the current playlist and position to resume after a restart. Called `playliststate` in the settings.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Follow the playing track**    | When the track changes to another album, showing that album. On the browse page this selects it and scrolls the artist, album and track to the middle of their columns, unless you went to another artist or album there or are typing in a filter; elsewhere it opens the album page. Called `followTrack`.                                                                                                                                                                                                                                                                                                                                           |
| **Visualiser**                  | The moving graphic on the now playing page, or in a **floating window**, drawn by a plugin, such as a **spectrum analyser**, classic **LEDs**, a **spectrogram** or **VU meters**. Called **visualizer** in the code, the plugin API and Preferences. The `visualizer` setting has the chosen one as `<plugin>/<id>`.                                                                                                                                                                                                                                                                                                                                  |
| **Floating window**             | A small window of a plugin that stays on top of other apps, such as the _Mini player_ (Document Picture-in-Picture). `host.floatingWindow` in the plugin API.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Media Session**               | The browser feature that puts the playing track on the lock screen, with a bar to seek, and makes media keys work.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Launch queue**                | Audio and playlist files, or shortcuts, the operating system opens with the installed app, handled in [`src/utils/launch-queue.ts`](../src/utils/launch-queue.ts). Files become a **drop**.                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **Output**                      | Where the player sends the music: the **local output** or a **remote output**. The player gives commands (load, play, pause, seek, stop) and hears back position, state and the track's end. `PlayerOutput` in [`src/components/player/output.ts`](../src/components/player/output.ts).                                                                                                                                                                                                                                                                                                                                                                |
| **Local output**                | Playing in this browser: two `<audio>` elements, one playing while the other loads the **next track** during the last 30 seconds, so it starts without a pause. ReplayGain, the equalizer, balance and the visualisers' audio live here. `LocalOutput`.                                                                                                                                                                                                                                                                                                                                                                                                |
| **Target**                      | A device on the network that node-mp3stream plays on: a TV, speaker or receiver, by **Cast** or **DLNA**, or the JSMusicDB app on another device of the same account (`jsmusicdb`, see **receiver**). The server finds them and keeps the list; the `TargetsService` holds it and the chosen one. Called **device** in the UI.                                                                                                                                                                                                                                                                                                                         |
| **Remote output**               | Playing on a **target**: the server streams the file to the device and keeps going with the next tracks while the app sleeps. The visualisers do not apply, except on a DAC player (see **shadow audio**), nor do the equalizer, balance and ReplayGain, except on a DAC player that shares its device: it gets ReplayGain, and the equalizer and balance when _Use on_ that device is on (the setting `soundTargets`). `RemoteOutput`.                                                                                                                                                                                                                |
| **Play on**                     | The button in the player bar and on Now playing that picks the **target**, or _This device_. The track moves over at its position. With _Play on other devices_ turned off, `TargetsService` has no targets, and the menus, following and playing elsewhere aren't loaded.                                                                                                                                                                                                                                                                                                                                                                             |
| **Connect**                     | Choosing a **target** in **Play on**: the track moves to the device at its position, and this device steers it from its player bar and lock screen until it **disconnects**. A **receiver** is connected only by a track sent to it; its pill names the device that connected.                                                                                                                                                                                                                                                                                                                                                                         |
| **Disconnect**                  | Ending a **connection**, from either side: _This device_ in **Play on** brings the music back to this device, and the device stops; the × on a **receiver**'s pill **takes over**. The receiver is free again, so it can **connect** to the device that played on it. Closing the app or losing the network doesn't disconnect: the device plays on, and the app catches up when it is back. Nor does a restart of the server, from node-mp3stream 9.0.1 on, or another app that plays its own music on the device: this app then pauses and says so, and _Play_ brings the music back there.                                                          |
| **Play log**                    | What node-mp3stream played on a target, kept for 24 hours. After sleep the app reads it to catch up and to **scrobble** the plays it missed, with the time each started.                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Silent loop**                 | A silent `<audio>` the app plays while a target plays, so a phone keeps the lock-screen controls and the app awake. It is never scrobbled and never reaches plugins or visualisers.                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Shadow audio**                | The music a DAC player plays, played along in this browser without a sound, for the visualisers to listen to. It follows the position the player reports, a bit faster or slower to stay with it, and only runs while a visualiser shows, as it downloads the music again. `ShadowAudio` in [`src/components/player/shadow-audio.ts`](../src/components/player/shadow-audio.ts).                                                                                                                                                                                                                                                                       |
| **Receiver**                    | The installed app as a **target** for the account's other devices: `ReceiverService` registers it while its event stream is open, carries out the commands that come in on that stream through the player, and reports back. What it plays is a `remote` playlist, neither remembered nor scrobbled here. In the app only, with _Play here from other devices_.                                                                                                                                                                                                                                                                                        |
| **Following**                   | Seeing and controlling what another device of the account plays **of its own**; the music stays that device's, which scrobbles it. The receiver tells the server what plays (`NowPlayingPublisher`), with the **queue** and its **revision**, a new one for each change, and carries out the followers' buttons, Queue (`append`) as well. Not Play on, where the controller owns the music. The follower has a `FollowService`, and `<lit-follow-player>` in place of the **player**: the **current playlist** is the one of the followed device meanwhile, and its own stays stored. With no player here, `<follow-bar>` offers a device that plays. |
| **Take over**                   | The × on the _From Android phone_ pill of a **receiver**, which **disconnects**: the music plays on there as that device's own playlist, and the device that played on it goes back to _This device_, paused. Next, Previous and Play on there take over too.                                                                                                                                                                                                                                                                                                                                                                                          |

## Playlists

A playlist's **type** says where its tracks come from, and what **continuous
playback** plays next.

| Type       | Name in the app            | Tracks                                                                                             | What comes next                                     |
| ---------- | -------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `album`    | the album's name           | An album, from the chosen track.                                                                   | The next album of the artist, then the next artist. |
| `random`   | _100_ random tracks        | Tracks picked at random from the collection.                                                       | More random tracks.                                 |
| `playlist` | the name given             | What a plugin made, such as a radio, your loved tracks or Weekly Jams, or albums that were queued. | What the plugin picks, or nothing.                  |
| `dropped`  | the album, folder or title | Audio files dropped on the window, opened from the menu, or opened with the installed app.         | None: there is nothing to continue with.            |

**Playlist size** (`playlistSize`) is how many tracks generated playlists
get, between 10 and 250.

Making a playlist can take a while, as it asks Last.fm or ListenBrainz for
tracks. Choosing another one on the Playlists page, or leaving the page,
cancels it. One made for continuous playback is never cancelled that way.

## Dropped files

Playing audio files from the user's own computer, without uploading them.
The code is in [`src/utils/drop/`](../src/utils/drop/).

| Term                      | Meaning                                                                                                                                                                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Drop**                  | Files or folders dragged onto the window, or chosen with _Open Files…_ or _Open Folder…_ in the main menu, or opened with the installed app. A drop replaces the current playlist, unless nothing in it plays.                                    |
| **Dropped playlist**      | The current playlist a drop makes: type `dropped`. It stays in memory with its files; what is saved holds only file handles (Chromium), so tracks without one cannot be resumed after a restart.                                                  |
| **Dropped file**          | An audio file of a drop. It plays from the user's computer, even when the collection has the same track.                                                                                                                                          |
| **Local track**           | A dropped file as a track (`LocalTrack`): it has the shape of a collection track, plus `local` with the file, where each detail came from (tag, cue sheet, path, collection or lookup) and the collection track it matches, if any.               |
| **Stand-in album**        | The album and artist of a local track that is not in the collection. It has no letter, so it has no page, and nothing links to it.                                                                                                                |
| **In the collection**     | A dropped file that matches a collection track: same artist, album and place on it, or same artist and title, within two seconds of its length. It shows the collection's details; its label offers _Use collection file_ or _Keep dropped file_. |
| **In-folder art**         | An image in the folder of a dropped file: _cover_, _folder_, _front_, _album_ or _albumart\*_, else the largest. It comes before the picture in the tags.                                                                                         |
| **Playlist file**         | A dropped `.m3u`, `.m3u8` or `.cue`. Its entries are found in the drop first, then in the collection.                                                                                                                                             |
| **Cue sheet**             | A `.cue` file, or one embedded in a FLAC: it splits one audio file into tracks.                                                                                                                                                                   |
| **Segment**               | The part of a file a cue sheet track plays, from its `INDEX 01` to the next track's. Its position, length and scrobble are the track's own; the next track of the same file plays on without a gap.                                               |
| **Hidden track**          | Audio before track 1 of a cue sheet that is longer than two seconds: track 0.                                                                                                                                                                     |
| **Upload**                | Dropped files the collection doesn't have, sent to the server and saved in the music folder. Only for accounts with the upload right. Files the server has already, by SHA-256, are not sent.                                                     |
| **Replace in collection** | A dropped file that takes the place of its collection copy: same folder and name, with the collection's details. The old file is kept for 30 days.                                                                                                |
| **Naming scheme**         | Where the server saves an uploaded file: a foobar2000 title formatting pattern for tracks, and one for an album in one file with a cue sheet.                                                                                                     |

## Listening history

Except for scrobbles, recently listened and new releases, these are terms of
the [Listening history plugin](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/history).

| Term                  | Meaning                                                                                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Scrobble**          | See [Scrobble](#scrobble).                                                                                                                                                                  |
| **Recently listened** | The last tracks the user played, from Last.fm or ListenBrainz, on the home page.                                                                                                            |
| **Listening history** | The plugin's page (`/plugins/history/<period>`) with what the user played over a **period**, from the scrobbles Last.fm or ListenBrainz keep: it keeps none of its own.                     |
| **Period**            | Week, month, year or all time. Last.fm counts back from today (the last 7, 30 or 365 days); ListenBrainz uses its own weekly, monthly and yearly statistics, which it works out once a day. |
| **Source**            | Where the listening history comes from: Last.fm or ListenBrainz. With both linked, the user picks one; the two are never added up, as they usually hold the same scrobbles.                 |
| **Timeline**          | Scrobbles per day (a week or a month), per month (a year) or per year (all time), as bars.                                                                                                  |
| **Listening clock**   | Scrobbles per weekday and hour, in the user's time zone. From Last.fm only for a week or a month, to keep the calls few.                                                                    |
| **This week**         | The plugin's panel on the home page: this week's top artist and album and the number of scrobbles.                                                                                          |
| **New releases**      | Albums that came out lately by artists in the collection, on the home page and the artist's page. They come from plugins, such as _New releases_, which asks ListenBrainz.                  |

## Accounts and sign-in

| Term                         | Meaning                                                                                                                                                                                                   |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sign-in** / **login flow** | The steps shown until every account is set up: node-mp3stream, then Last.fm, then ListenBrainz. Each is a **login step** ([`src/components/login/login-step.ts`](../src/components/login/login-step.ts)). |
| **Skip**                     | Choosing not to link Last.fm or ListenBrainz. The choice is remembered, so the step is not shown again.                                                                                                   |
| **Link** / **unlink**        | Connecting or disconnecting Last.fm or ListenBrainz in Preferences › Accounts. Unlinking shows that account's sign-in step again.                                                                         |
| **Logout**                   | Signing out of node-mp3stream.                                                                                                                                                                            |
| **Account change**           | Any sign-in, skip, link, unlink or logout. The `SessionService` announces it, and the parts of the app that depend on that account update.                                                                |
| **Login preview**            | A development aid: `toggleLogin('…')` in the console shows a sign-in step without changing any account.                                                                                                   |
| **Scan preview**             | A development aid: `fakeScan(…)` in the console shows the scan progress in the header bar without a scan on the server.                                                                                   |

## Navigation and pages

| Term                            | Meaning                                                                                                                                                                                                                            |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Route**                       | A page address, such as `/artists` or `/browse/CURE/DISINTEGRATION`. The routes are in [`src/routes.ts`](../src/routes.ts).                                                                                                        |
| **Outlet**                      | The part of the window where the current page is shown.                                                                                                                                                                            |
| **Header** / **header bar**     | The bar at the top: a back button on pushed pages, the view switcher or the page title, search and the main menu.                                                                                                                  |
| **View**                        | A top-level part of the app: Home, Artists, Albums and Playlists; with **Browse with columns** on, wide screens have Browse in place of Artists and Albums. Their tabs are the **view switcher**.                                  |
| **View switcher**               | The tabs for the views: in the header bar on wide screens, a bar at the bottom on phones.                                                                                                                                          |
| **Pushed page**                 | A page opened from a view, such as an artist, an album, a letter, search results or Now playing. It has a back button in the header bar; on wide screens the view switcher stays and the page shows its own title.                 |
| **Main menu**                   | The ☰ menu at the end of the header bar: Preferences pages, Keyboard Shortcuts and About, and "Restart to update" while an update waits.                                                                                          |
| **Preferences**                 | The dialog with the settings, on four pages: Accounts, Playback, Appearance and Library. `/settings/:page` opens it.                                                                                                               |
| **Letter bar**                  | The row of letters under the header on wide screens, to jump to a letter's artists. Off by default; the `letterBar` setting. Not with **Browse with columns**.                                                                     |
| **Jump list**                   | The popup with letters or years that opens from a list heading, to jump to another one. A bottom sheet on phones. [`src/components/jump-list/`](../src/components/jump-list/)                                                      |
| **Pinned heading**              | The letter or year heading that stays at the top of a long list as it scrolls.                                                                                                                                                     |
| **Pill**                        | A small, round label with one short fact about an item, such as _Played 12 times_ or _Not in collection_. In the code and for plugins it is `.tag` ([`tag.ts`](../src/styles/tag.ts)). See the [style guide](STYLEGUIDE.md#pills). |
| **Browse** / **column browser** | See [Browse](#browse).                                                                                                                                                                                                             |
| **Panes** / **columns**         | The artists, albums and tracks lists of the browse page.                                                                                                                                                                           |
| **Divider** / **split**         | The handle between the browse panes and the playlist. Its position is the `browseSplit` setting, in percent of the window height.                                                                                                  |
| **Album art overlay**           | The large album art that opens when the album art is clicked while it plays, with what is playing below it.                                                                                                                        |
| **Wide** / **narrow**           | Windows at least 1024 pixels wide, and smaller ones. Phones are narrow.                                                                                                                                                            |

## Album art

| Term                      | Meaning                                                                                                                                                                                                                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Album art**             | The cover of an album. The server (by mbid, or by the album's key in the collection when it has none) first; when it has none, Deezer, Last.fm and Cover Art Archive (by mbid) at once; when those have none either, Cover Art Archive and fanart.tv by release group, and iTunes by name. |
| **Release group**         | What MusicBrainz calls an album whatever its edition: all its releases together. Looked up on MusicBrainz from the mbid of the album.                                                                                                                                                      |
| **Artist art**            | The photo of an artist. The server (by mbid) first; when it has none, fanart.tv (by mbid) and Deezer at once.                                                                                                                                                                              |
| **Provider**              | One online source of art, in [`src/components/album-art/provider/`](../src/components/album-art/provider/).                                                                                                                                                                                |
| **Cloudinary**            | The service that makes art from a web address ready for the screen: cut to the size it shows, in a format the browser knows. While it fails, the art comes straight from its source. Not used for art the server has a **thumbnail** of.                                                   |
| **Thumbnail**             | Art of at most 400 by 400 pixels that art-downloader makes and the server gives next to the art itself. Lists and grids show it; large art is the art itself.                                                                                                                              |
| **Prepare album art**     | Looking up the art of all albums and artists, and having Cloudinary make it ready, so it shows sooner. Art with a **thumbnail** on the server is ready already. Started in Preferences › Library, on this device (`artService`).                                                           |
| **Dynamic accent colour** | Taking the accent colour from album art. Called `dynamicTheme` in the settings.                                                                                                                                                                                                            |

## Code

These terms are about how the app is built. [EVENTS.md](EVENTS.md) has the
details.

| Term                           | Meaning                                                                                                                                                                                                                                  |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Service**                    | Shared state with typed events, provided to components through `@lit/context`: `PlayerService`, `SettingsService`, `NavigationService`, `LibraryService`, `SessionService` and `TargetsService`, in [`src/services/`](../src/services/). |
| **Command**                    | A service method that asks for something, such as `player.next()`.                                                                                                                                                                       |
| **Notification**               | A service event that reports something, such as `track-change`.                                                                                                                                                                          |
| **Service consumer**           | The helper components use to listen to a service, cleaning up when the component goes away.                                                                                                                                              |
| **Setting**                    | A user preference, stored in the browser (IndexedDB) and listed with its default in [`src/utils/settings.ts`](../src/utils/settings.ts).                                                                                                 |
| **Update** / **release alert** | The prompt that a new version of the app is ready. The app updates itself without stopping the song.                                                                                                                                     |
| **Screenshot profile**         | The browser profile `pnpm screenshots` uses to take the screenshots of the docs and manifest.                                                                                                                                            |
| **Plugin**                     | A way to add pages and features, uploaded to node-mp3stream as a zip. See [PLUGINS.md](PLUGINS.md).                                                                                                                                      |

## Words to avoid

| Avoid                                 | Say instead                               | Why                                                                                     |
| ------------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------- |
| queue                                 | current playlist                          | JSMusicDB has no separate queue; playing something replaces the current playlist.       |
| song                                  | track                                     | The code and UI say track.                                                              |
| login (for Last.fm or ListenBrainz)   | link                                      | Those accounts are linked and unlinked; only node-mp3stream is signed in to and out of. |
| library page                          | the view's name (Artists, Albums, Browse) | There is no single library page.                                                        |
| tag, label (for what is on the page)  | pill                                      | A tag is what a music file has: its title, artist and so on.                            |
| skin, theme colour                    | accent colour                             | Theme means light, dark or system.                                                      |
| renderer, receiver, cast (in UI text) | device                                    | The UI says device; the code says **target** for the same thing.                        |
