# Plan: remote playback with Cast and DLNA

Status: in progress. The Cast-over-HTTP spike is done (2026-12-22, see [Cast
over HTTP](#cast-over-http)), spec 8.0.0 has the changes below and 8.1.0 the
album art, node-mp3stream plays on DLNA renderers and Cast devices, and
JSMusicDB plays on them with Play on. Cast works end to end on a Google TV
Streamer: JSMusicDB, node-mp3stream and the TV, with the controls; DLNA
works end to end too, on gmediarender (2026-12-22), with node-mp3stream in
Docker on a Synology NAS. Covers the API spec
(node-mp3stream-openapi-spec), node-mp3stream and JSMusicDB. Builds on the
remote-playback design that spec 7.0.0 already has. The custom Cast
receiver is built and registered (app ID `9217E5EF`, unpublished), tested
against fakes only; next is seeing it on the TV.

## Why

JSMusicDB plays in the browser it runs in. To hear the collection on a TV or
an amplifier, a user has to cast a whole browser tab, or install a browser on
the TV and steer a web page with a remote. Android TV has no Chrome, so the
app can't be installed there either.

With remote playback, JSMusicDB stays the remote control, on a phone or
computer, and the music plays on the TV or the amplifier: the device fetches
the file straight from node-mp3stream.

## Decisions

| Question                         | Decision                                                                                                                                                                                                                                                            |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Which protocols                  | **Google Cast and DLNA/UPnP AV**, behind one API. Cast is what every Android TV and Chromecast has built in; DLNA reaches amplifiers, receivers and TVs from other makers.                                                                                          |
| Who talks to the device          | **node-mp3stream**, as the spec has it. It is on the same network as the devices and runs all the time; a browser can't do SSDP or mDNS, and the Cast Web Sender SDK only works in Chrome.                                                                          |
| Who owns the queue               | **JSMusicDB** decides what plays (order, shuffle, previous, next), as the spec has it. It hands the server **the next tracks** as well, so the music goes on while the phone is locked or the tab sleeps (see [Keeping the music going](#keeping-the-music-going)). |
| Who scrobbles                    | **JSMusicDB**, as now: the Last.fm and ListenBrainz keys stay in the browser. The server keeps a log of what the device played, so plays made while the app slept are scrobbled when it comes back.                                                                 |
| Cast receiver                    | Google's **Default Media Receiver** first: nothing to register or host, and the spike showed it plays plain-HTTP media from the LAN. A custom receiver, hosted with the site, can come later for a screen that looks like JSMusicDB.                                |
| ReplayGain on a device           | **Not applied** in the first version: the spec says renderer volume must not be used for it, and the device fetches the original file. The custom Cast receiver can apply it later.                                                                                 |
| Transcoding                      | **None** in the first version. A file the device can't play fails with `UNSUPPORTED_MEDIA`, before it is sent, where the device says what it plays.                                                                                                                 |
| Who may control a target         | **Everyone signed in**: a target is a device in the house, not an account's. Anyone can pause, skip or take over what another account started.                                                                                                                      |
| Lock screen while a target plays | **A silent loop** plays on the phone, so the lock-screen controls and media keys stay, and the page keeps running.                                                                                                                                                  |

## What exists

- **Spec 7.0.0** (`api-spec/openapi.yaml`): `/api/playback/targets`,
  `/discover`, `/targets/{id}/media|play|pause|stop|position|volume|state`;
  the `playback.*` events on `/api/events`; `PlaybackTarget` with
  `capabilities`; `PlaybackTransportState`; `PlaybackErrorCode`. The target
  type enum has `dlna` only.
- **Media tokens** (`POST /api/media`, `purpose: renderer`): opaque, scoped
  to one file, with byte ranges. JSMusicDB already plays every track through
  them (`purpose: browser`).
- **node-mp3stream** (`src/app.ts`, around line 388): every `/api/playback`
  route is a stub that answers `501 UNSUPPORTED_OPERATION`.
  `src/modules/mediaTokens.ts` gives each token **15 minutes**, and the URL is
  built from the request's `Host` header.
- **JSMusicDB**: the player (`src/components/player/player.ts`) plays through
  two `<audio>` decks into an `AudioGraph` (ReplayGain, equalizer, balance,
  visualizers), with a `SegmentClock` for cue sheet tracks. Nothing knows of
  remote targets.

## How it works

```
JSMusicDB (phone)          node-mp3stream (NAS)              TV / amplifier
      │  PUT …/media  ───────────▶  media token, renderer URL
      │                             Cast LOAD / DLNA SetAVTransportURI ──▶
      │                                                     GET /api/media/{token}
      │  ◀── SSE playback.state / position / ended ◀── status polling / GENA events
```

1. JSMusicDB lists the targets and lets the user pick one.
2. For each track it calls `PUT /targets/{id}/media` with the track's path,
   its cue segment and its metadata, and the tracks after it.
3. node-mp3stream makes a renderer token, gives the device its URL, starts
   playback and reports what the device does as `playback.*` events.
4. JSMusicDB follows those events: the progress bar, the next track,
   scrobbling.

## The spec (8.0.0)

New fields and values are additive, but the release that implements remote
playback is a good moment for 8.0.0, as the first one in which the endpoints
work. Changes:

- **`PlaybackTargetType`**: add `cast`. Cast target IDs are
  `cast:<id>`, from the `id` in the device's mDNS TXT record, which stays the
  same when its address changes.
- **`PlaybackTarget`**: add optional `formats` (MIME types the device says it
  plays; DLNA from `ConnectionManager.GetProtocolInfo`, Cast from a fixed
  list), so JSMusicDB can grey out a target for a track before it tries.
- **`LibraryPlaybackSource`**: add optional `segment: { startMs, endMs? }`
  for cue sheet tracks. The server seeks to the start and stops the device at
  the end, and sends `playback.ended` then: it is closer to the device than
  the app and polls it anyway.
- **Upcoming tracks**: `LoadMediaRequest` gets optional `next`: up to 3
  `{ source, metadata }`. When the current one ends, the server loads the next
  one itself, sends `playback.ended` for the old one and `playback.state` for
  the new one, with its `metadata.id`. `PUT /targets/{id}/next` replaces the
  list when the queue changes (shuffle, a track added, a track removed).
- **Play log**: `GET /api/playback/targets/{id}/log?since=<date-time>`: the
  tracks the device played that started after then, with `metadata.id`, the
  time each started and how long it played. Kept in memory, for the last 24
  hours. `since` is a time, not an event ID: the server numbers its events
  from 1 again after a restart, so an event ID would skip new plays.
- **`playback.state`** and **`PlaybackState`**: add the `metadata.id` of the
  track (`trackId`), so a client that comes back knows what plays without
  keeping `mediaId`s.
- **Media tokens for renderers**: say that a renderer token lives until its
  device loads other media, or 15 minutes after its last request, whichever
  is first: a device fetches byte ranges for as long as the track plays.
- **Renderer URL**: say that a renderer URL uses the server's address on the
  local network (`RENDERER_BASE_URL`), never the `Host` of the request that
  asked for it.
- **Events and control**: `playback.*` events go to every signed-in client,
  and every signed-in account may load, control and take over any target: a
  target is a device in the house, not an account's. Loading and controlling
  need a signed-in account, as now; nothing ties a target to the account that
  started the music.

## node-mp3stream

### Modules

| Module                              | Does                                                                                                                                                                                                                                                                                                                                                                 |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/modules/playback/targets.ts`   | The list of targets, by ID; `target-added`, `-updated` and `-removed` events; a target that misses three discoveries in a row is unavailable, then removed.                                                                                                                                                                                                          |
| `src/modules/playback/discovery.ts` | SSDP `M-SEARCH` for `urn:schemas-upnp-org:device:MediaRenderer:1`, and mDNS for `_googlecast._tcp`, at start, every 5 minutes, and on `POST /discover`.                                                                                                                                                                                                              |
| `src/modules/playback/dlna.ts`      | AVTransport (`SetAVTransportURI` with DIDL-Lite metadata, `Play`, `Pause`, `Stop`, `Seek` REL_TIME, `GetPositionInfo`, `GetTransportInfo`), RenderingControl (`SetVolume`, `SetMute`) and ConnectionManager (`GetProtocolInfo`), as SOAP over `fetch`. GENA subscription for transport state where the device has it; `GetPositionInfo` once a second while playing. |
| `src/modules/playback/cast.ts`      | The Cast v2 protocol: TLS on port 8009, `CONNECT`, launch the Default Media Receiver (`CC1AD845`), `LOAD`, `PLAY`, `PAUSE`, `STOP`, `SEEK`, `SET_VOLUME`, `GET_STATUS` once a second while playing, heartbeat.                                                                                                                                                       |
| `src/modules/playback/session.ts`   | One session per target: the current track, the upcoming ones, the segment end, the play log; turns what the device reports into `playback.*` events.                                                                                                                                                                                                                 |

Pick the libraries in a spike: candidates are `node-ssdp` and
`multicast-dns` (or `bonjour-service`) for discovery, and a maintained Cast
client such as `@foxxmd/chromecast-client`. The DLNA SOAP calls are few and
small enough to write; older DLNA packages (`upnp-device-client`,
`dlnacasts`) are unmaintained.

### Media tokens

- `createMediaResource` takes a purpose. A renderer resource expires 15
  minutes after its last request instead of after its creation, and the
  session revokes it when the device loads other media.
- The renderer URL is built from `RENDERER_BASE_URL`. Without it, from the
  first private IPv4 address of the server and `PORT`. Never from `Host`:
  JSMusicDB may reach the server through a proxy or `localhost`, which a TV
  can't.

### Configuration

| Variable            | Default                     | Does                                                                  |
| ------------------- | --------------------------- | --------------------------------------------------------------------- |
| `REMOTE_PLAYBACK`   | `true`                      | `false` turns discovery off; the endpoints then answer `501`, as now. |
| `RENDERER_BASE_URL` | first private IPv4 + `PORT` | The address devices fetch the music from.                             |

The README says: discovery uses multicast, so in Docker the container needs
host networking (`network_mode: host`), as on a Synology NAS; and devices
fetch the music from the server, so a firewall on the server must let them
reach `PORT` (with ufw: `ufw allow from 192.168.1.0/24 to any port 16882
proto tcp`, for that network and port).

### Cast over HTTP

The Default Media Receiver is a web page served over HTTPS, and Chrome
upgrades or blocks plain-HTTP audio on an HTTPS page. A spike on 2026-12-22
tested whether a Cast device still plays `http://192.168.x.x/…` media.

**It does.** On a Google TV Streamer (Android TV), with the Default Media
Receiver launched over the Cast protocol from Node and the media on a
plain-HTTP server on the LAN:

| Test                                   | Result                                                                  |
| -------------------------------------- | ----------------------------------------------------------------------- |
| MP3, AAC (M4A), Opus, Ogg Vorbis, WAV  | Plays                                                                   |
| FLAC 16-bit/44.1 kHz and 24-bit/96 kHz | Plays                                                                   |
| ALAC (M4A)                             | `LOAD_FAILED`                                                           |
| With and without CORS headers          | The same: CORS is not needed                                            |
| HTTPS                                  | Never tried: the device fetched over plain HTTP, with `Range: bytes=0-` |
| Seek (40 s FLAC, to 30 s)              | At 30.0 s at once, and plays on                                         |
| End of a track                         | `IDLE` with `idleReason: FINISHED`, within half a second of the end     |
| Status while playing                   | `currentTime` once a second with `GET_STATUS`                           |
| Launch, load                           | About 2 s to launch the receiver; about 0.1 s from `LOAD` to `PLAYING`  |

So Cast uses the same plain-HTTP renderer URLs as DLNA, without HTTPS or
CORS. Learned for `cast.ts`:

- `LOAD` needs the `sessionId` of the launched receiver; without it the
  receiver ignores it. A new `LOAD` cancels one that is still loading.
- `STOP` takes the `mediaSessionId` from `MEDIA_STATUS`; `RECEIVER_STATUS`
  has `status` as an object, `MEDIA_STATUS` as an array.
- The heartbeat (`PING`/`PONG`) is needed, or the device drops the
  connection.
- The test files were small enough that the device had fetched them whole
  before the seek. Seeking in a long file, which needs a new range request,
  is still to be tried against node-mp3stream's `/api/media`.

**A firewall on the server blocks it.** The device fetches the music from the
server, so the server's port must accept connections from the devices. The
spike's first run failed for that reason alone: the machine serving the media
had ufw with a `DROP` input policy, and no request arrived.

## JSMusicDB

### The player's output

The player plays a track through an **output**:

- `LocalOutput`: what the player does now: the two decks, the `AudioGraph`
  and the `SegmentClock`.
- `RemoteOutput`: calls the playback API and follows the `playback.*` events
  for its target.

Both take `load(track, next)`, `play()`, `pause()`, `seek(ms)`,
`setVolume()`, `stop()`, and report `position`, `state`, `ended` and
`error`. The player keeps the playlist, shuffle and the next track, and no
longer touches the `<audio>` elements itself. This is most of the work in
JSMusicDB, and is worth doing on its own first, with `LocalOutput` only and no
change in behaviour.

### Picking a target

- A **Play on** button in the player bar and on Now playing, shown once the
  server has a target: _This device_ and each target by name, with a TV or
  speaker icon from its type. A target that can't play the track (by
  `formats`) is disabled, with the reason.
- Switching moves the current track at its position: stop here, load there
  at `positionMs`, and back.
- While a target plays, the player bar says _Playing on Living Room TV_, the
  equalizer, balance and visualizers are hidden. The device's volume is left
  to the device and its remote: the player has no volume slider.

### Keeping the music going

A phone that is locked, or a background tab, may stop running JavaScript.
With the upcoming tracks on the server, the music goes on anyway, for as many
tracks as the server has; each `playback.ended` makes JSMusicDB send the next
one again. When the app comes back:

1. Read `GET /targets/{id}/state`: which track plays.
2. Move the playlist to that track.
3. Read the play log since the start of the last play it scrobbled, and scrobble each play that
   counts, with the time it started (Last.fm takes plays up to two weeks old,
   ListenBrainz any).

### Lock screen and media keys

The Media Session API only shows on the lock screen while the page plays
audio, and a target leaves the phone silent. So while a target plays,
`RemoteOutput` plays a **silent loop** on the phone:

- A short silent file in the app (a few seconds, looped), played through its
  own `<audio>` element, not through the `AudioGraph` or the decks: it is never
  a track, never scrobbled, and never reaches plugins or visualizers.
- It plays and pauses with the target: `playback.state` `playing` starts it,
  `paused`, `stopped`, `idle` and `error` stop it, so the lock screen shows
  the right button. The media session's metadata and position state come from
  the target's track, not from the loop.
- The lock-screen and media-key actions (play, pause, previous, next, seek)
  go to the target through the player, as the player's own buttons do.
- It also keeps the page running on a locked phone, so the app follows the
  target live. The upcoming tracks and the play log on the server stay: a
  browser may still end the page, and a computer may sleep.
- Switching back to _This device_ stops the loop before the decks start.

### What a device doesn't do

| Feature                      | On a target                                                                                                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| ReplayGain                   | Not applied (later: custom Cast receiver)                                                                                                                                                  |
| Equalizer, balance           | Hidden                                                                                                                                                                                     |
| Visualizers                  | Hidden; Now playing shows the art                                                                                                                                                          |
| Gapless                      | No: a short gap between tracks. DLNA `SetNextAVTransportURI` and the Cast queue can close it later                                                                                         |
| Cue sheet tracks             | Played by the server's segment handling; the start and end may be off by up to a second                                                                                                    |
| Dropped files (Drop to play) | Not on a target: they are not on the server                                                                                                                                                |
| Formats                      | What the device plays. Cast (tested on a Google TV Streamer): MP3, AAC/M4A, FLAC up to 96 kHz/24-bit, Opus, Vorbis, WAV. ALAC fails to load; APE, WavPack and DSD are not supported either |

### Plugins

- `host.player` reports the target's position and state as it does the local
  ones; plugins need no change.
- Visualizers get no audio while a target plays; the host stops them, as when
  the music pauses.
- Since API 5.1: `host.player.target`, `{ id, name, type }` or `undefined`
  on this device, so a plugin can say where the music plays, and the
  `target-change` event when that changes.

## Custom Cast receiver

The Default Media Receiver shows the album art and the track's names on a
plain screen, and plays the file as it is. A receiver of our own makes the TV
look like JSMusicDB. ReplayGain can follow, as a nice to have. The equalizer
and the balance stay on this device only: a TV or speaker is set up for its
room already. DLNA devices stay as they are: a renderer has no page to run
our code.

### What it is

- A Cast Web Receiver page (the Cast Application Framework, CAF, Web Receiver
  SDK v3), hosted with the site at `https://www.arielext.org/cast/`. Its
  source lives in JSMusicDB (`site-src/cast/`) and `pnpm site:build` builds
  it with the site. It is open source like the rest; anyone can read what
  runs on their TV.
- Registered once as a **Custom Receiver** in the Google Cast SDK Developer
  Console (a one-time US$5 fee), which gives it an **app ID**. Until the app
  is published it runs only on devices registered there by serial number;
  once published, on every Cast device, so every JSMusicDB user can use the
  same app ID.
- node-mp3stream launches that app ID instead of `CC1AD845`: a
  `CAST_APP_ID` setting. Its default stays the Default Media Receiver until
  the receiver is published; then the default becomes the JSMusicDB receiver.
  If a launch fails (the app is not available to that device), the session
  falls back to the Default Media Receiver, so playback never depends on it.
- The rest stays as it is: node-mp3stream still sends `LOAD`, `PLAY`,
  `PAUSE`, `SEEK` and `STOP` on the media namespace, and the CAF
  `PlayerManager` on the receiver handles them as the Default Media Receiver
  does. node-mp3stream's session, play log and upcoming tracks don't change.

### The screen

- A blurred, darkened copy of the album art as the backdrop, the art large,
  then the title, artist, album and year, the progress with the time, and
  the next track. Colours and type from the app's design, the accent from
  the art.
- Paused: the screen dims and says so. Idle (launched, nothing loaded): the
  JSMusicDB logo.
- Album without art: the backdrop falls back to the accent colour and the
  app's placeholder.
- Made for a TV: large type, safe margins (5% on each side), nothing that
  needs a remote; burn-in kept in check by moving the content slightly every
  few minutes while paused.

### The sound

The receiver plays the file as it is, as the Default Media Receiver does: no
equalizer and no balance on a device.

**ReplayGain**, a nice to have, after the screen:

- JSMusicDB already works out the gain for each track (album gain for an
  album playlist, else track gain, −11 dB untagged). It would send that number
  with each track (`gainDb` on the queue item, in a minor spec version), and
  node-mp3stream would pass it in `LOAD`'s `customData`, also for the tracks
  it starts by itself. The Default Media Receiver ignores `customData`.
- The receiver plays through its own `<audio crossorigin="anonymous">`
  (`PlayerManager.setMediaElement`) and applies the gain with a Web Audio gain
  node, never with the device's volume, as the spec requires.
- Web Audio only hears media from another origin when the response allows
  it. node-mp3stream already sends `Access-Control-Allow-Origin: *` and
  answers Chrome's private-network preflight
  (`Access-Control-Allow-Private-Network`). Whether the receiver, on a public
  HTTPS origin, may read media from a private address this way is the one
  risk; the receiver's debug level meter checks it. If it may not, there is no ReplayGain on Cast,
  and the screen is unaffected.

### No spike

The Default Media Receiver is itself a CAF receiver on an HTTPS page, and
plays `http://` media from the LAN; ours is the same kind of page, so the
first track it loads answers that. A hidden debug overlay (`?debug` in the
receiver's URL, or a message from node-mp3stream) shows load errors and,
for ReplayGain later, a level meter that tells whether Web Audio hears the
media. Seeking in a long file is tried with the Default Media Receiver.

### What it needs from you

- A Google account in the [Google Cast SDK Developer
  Console](https://cast.google.com/publish), and the US$5 fee.
- A Custom Receiver there: _JSMusicDB_, URL
  `https://www.arielext.org/cast/`. It gives the app ID.
- The Google TV Streamer added as a test device by its serial number
  (Settings › System › About on the TV). It takes about 15 minutes, and the TV
  must restart before it loads unpublished receivers.
- Deploying the site, which puts the pages on www.arielext.org. The deploy
  script copies folders as hashed asset folders today, so a page in a sub
  folder needs a change there first.

## Order of work

1. **Spec 8.0.0**: the changes above. Done. (The Cast-over-HTTP spike, which
   came first, is done too: Cast needs no HTTPS.)
2. **node-mp3stream, DLNA**: discovery, the session, media, play, pause,
   stop, seek, volume, state, events, upcoming tracks, segments, the log.
   Test with Kodi (UPnP renderer on) and BubbleUPnP Renderer on Android TV,
   and with an amplifier if there is one. Done, with tests against a fake
   renderer, and played on gmediarender (gmrender-resurrect) on Linux,
   with node-mp3stream in Docker (host networking) on a Synology NAS.
   Without GENA: the session asks the device for its state every second.
   On that NAS neither the M-SEARCH nor its unicast answers got across,
   while the devices' own NOTIFY announcements to the multicast group did:
   node-mp3stream also listens on port 1900 (next to DSM's UPnP), keeps each
   MediaRenderer that announces itself until byebye or its max-age, and
   starts a round when one comes or goes.
3. **JSMusicDB, the output**: `LocalOutput`, with no change in behaviour.
   Done: `PlayerOutput` in `src/components/player/output.ts`, `LocalOutput`
   in `local-output.ts`, and the player tests use a fake output.
4. **JSMusicDB, remote**: `RemoteOutput`, Play on, catching up after sleep,
   the lock screen. Done: `RemoteOutput` and the silent loop in
   `remote-output.ts`, the devices in `TargetsService`, Play on in the player
   bar and on Now playing; the equalizer, balance and visualizers step aside
   while a device plays; plugins get `host.player.target` and
   `target-change` (API 5.1). The device's volume is not controlled from the
   app: left to the device. Tried with Cast and DLNA devices. Still to do: Safari on iOS may not start the silent loop, as it starts
   after the server answers rather than in the click.
5. **node-mp3stream, Cast**: the Default Media Receiver over plain HTTP, as
   the spike did. Try seeking in a long file first. Done: `castv2.ts` (the
   messages), `mdns.ts` (discovery) and `CastRenderer` in `cast.ts`, tested
   against a fake Cast device; discovery and a status read work against the
   Google TV Streamer, which reports its volume as fixed. mDNS asks from port
   5353, shared with Avahi, so the answers come to the mDNS group: ufw drops
   answers sent straight back to another port. DLNA's SSDP answers come
   straight back, so a firewall must let UDP from port 1900 in. Plays end to
   end on the Google TV Streamer, with the controls.
   **Album art** (spec 8.1.0): JSMusicDB sends the album's MusicBrainz ID and
   key with each track; the server finds the art in its artwork cache, which
   it serves without signing in, and gives the device its URL: Cast shows it
   behind the track's names, DLNA gets it as `upnp:albumArtURI`. An album
   without cached art plays without it. Still to do: seeking in a long file
   on a real device.
6. **Custom Cast receiver** (see [Custom Cast
   receiver](#custom-cast-receiver)):
   1. Register the app ID and the test device (you); the deploy script's sub
      folders. Done: the app is _JSMusicDB_, `9217E5EF`, a Custom Receiver at
      `https://www.arielext.org/cast/`, without guest mode or audio-only
      devices (a speaker falls back to the Default Media Receiver). The deploy
      script copies a folder with a page in it, such as `cast/`, whole.
   2. The receiver's screen, with the debug overlay, and `CAST_APP_ID` with
      the fall back to the Default Media Receiver in node-mp3stream. Done,
      tested against fakes: `site-src/cast/` (art and its blurred backdrop,
      the names, the progress, the next track, paused drifting against
      burn-in); node-mp3stream sends the next track and a cue sheet's times
      in `LOAD`'s `customData`, a changed next track on
      `urn:x-cast:org.arielext.jsmusicdb`, and falls back for 15 minutes when
      the app can't start. `CAST_DEBUG=true` shows the overlay. Still to do:
      seeing it on the TV.
   3. Publish the receiver, and make it node-mp3stream's default.
   4. Nice to have: ReplayGain on the receiver (`gainDb` on the queue item,
      a minor spec version), if the debug level meter moves.
7. **Later**: gapless; transcoding for formats a device can't play.

node-mp3stream 8.0.0 and JSMusicDB 5.x (minor: nothing breaks for those who
don't use it) are released together; JSMusicDB shows **Play on** only when the
server answers `GET /targets` with something other than `501`.

## Tests

- **node-mp3stream**: a fake DLNA device (an HTTP server answering the SOAP
  calls and a scripted position) and a fake Cast device (the protocol over a
  local TLS socket): load, play, pause, seek, the end of a track, the next
  track loaded by the server, a segment that ends mid-file, a device that
  goes away, a token that is revoked when the device loads other media, a
  renderer URL from `RENDERER_BASE_URL` and never from `Host`.
- **JSMusicDB**: the player with a fake output; `RemoteOutput` with a fake
  API and event stream; switching between this device and a target at the
  current position; catching up after sleep (the playlist moves, plays that
  count are scrobbled with their start time, the rest not); Play on disables
  a target for a format it doesn't play; the silent loop plays and pauses with
  the target, stops before this device plays again, and is never scrobbled.

## Documentation

- node-mp3stream README: remote playback, the variables, Docker with host
  networking, and a firewall that lets the devices reach the server.
- JSMusicDB `docs/PLUGINS.md`: `host.player.target` and `target-change`. Done.
- JSMusicDB `docs/DOMAIN.md`: _target_, _output_, _play log_. Done, with
  _Play on_ and the _silent loop_.
- The site: a "Play on your TV" section once it ships.

## Open questions

- For ReplayGain on Cast: can a custom receiver's Web Audio hear media from
  the LAN (CORS and private network access from a public HTTPS page)? The
  receiver's debug level meter answers it. Cast over HTTP was answered by the first spike.
