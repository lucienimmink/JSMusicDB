# Play on another JSMusicDB

Status: 8.3.0 built, to try between two real devices. Covers the API spec (node-mp3stream-openapi-spec),
node-mp3stream and JSMusicDB. Builds on remote playback (Play on, Cast and
DLNA), which is done; its plan is in the git history
(`docs/remote-playback-plan.md`, removed after 5.1).

## Why

Play on sends the music to a TV or a speaker. The same idea works between
JSMusicDB's own windows: the phone in your hand as the remote for the
desktop app by the stereo. Both are signed in to the same server as the same
account, and the server already has an event stream to each of them.

## Decisions

| Question              | Decision                                                                                                                                                                                                                                                                                                                                                                                                                           |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What it is            | Another kind of **target**, `jsmusicdb`, next to `cast` and `dlna`: another JSMusicDB window that is signed in to the same server. Play on lists it with the devices.                                                                                                                                                                                                                                                              |
| Who sees it           | **The same account only.** Unlike a TV, a JSMusicDB window belongs to whoever signed in there: another account neither sees it nor controls it.                                                                                                                                                                                                                                                                                    |
| Which windows         | **The installed app only**, on both sides. A window takes part when it runs as an app (`display-mode` standalone, minimal-ui or window-controls-overlay) and allows it: Preferences › Playback › _Play here from other devices_, on by default. A browser tab is left out: it doesn't become a device, and its Play on doesn't list app windows (TVs and speakers stay). A window never lists itself.                              |
| Its name              | **_This device's name_** in the same place, by default from the browser and system, such as _Chrome on Linux_ or _Android phone_, and a kind (computer or phone) for its icon.                                                                                                                                                                                                                                                     |
| How it plays          | **As a renderer, through the server.** node-mp3stream gets a `ClientRenderer`: its commands go to that window over the event stream, and the window answers and reports its state over HTTP. The session, the upcoming tracks, the play log and the events stay as they are, for all targets.                                                                                                                                      |
| What the window plays | **The track, from the collection.** It looks the track up by id in its own copy of the collection (same server, same collection), and plays it through its own player: Now playing, the album art, ReplayGain, its equalizer and balance, its visualizers.                                                                                                                                                                         |
| Media address         | **The window's own**, as for anything it plays: its player asks its server for a media URL, at the address it uses for the server (HTTPS, or from outside), never `RENDERER_BASE_URL`. The `mediaPath` in the command goes unused and expires; the window's player keeps ReplayGain, cue sheets and gapless as they are.                                                                                                           |
| Scrobbling            | **By the controller, from the play log**, as for every target. The window that plays doesn't scrobble while it is controlled, so nothing counts twice.                                                                                                                                                                                                                                                                             |
| The controller's side | **Almost nothing new**: `RemoteOutput`, Play on, catching up after sleep and the lock screen work as they do for a TV. It sends its window's name with its calls, for the pill, and lets go when the window takes over.                                                                                                                                                                                                            |
| Taking over           | **The last one wins.** A command to a window that plays something of its own stops that first. The controlled window shows a pill, _Controlled from Android phone_, with an × at its end: the × takes over. The music goes on there as the window's own, and the controller sees the target let go (`TAKEN_OVER`) and goes back to _This device_, paused. Playing something else in the controlled window takes over the same way. |
| Gaps between tracks   | **None**: the window gets the controller's whole playlist and plays on through it by itself, loading the next track before the end as it does for its own music. The server follows it to the next track without loading it again (8.3.0).                                                                                                                                                                                         |
| Versions              | Spec **8.2.0** (additive: a new target type, three endpoints, one event) and **8.3.0** (additive: `X-Client-Id`, the whole playlist, the `next` command, renewing), node-mp3stream 8.x, JSMusicDB 5.x.                                                                                                                                                                                                                             |

## How it works

```
phone (controller)                 node-mp3stream                     desktop app (target)
  POST /targets/jsmusicdb:k1/media ─▶ session ─▶ ClientRenderer.load
                                                  └─ SSE playback.command ─▶ looks up the track,
                                                     (only to window k1)       plays /api/media/<token>
                                     ◀─ POST /playback/clients/k1/reports ◀─  {requestId, ok, state}
  ◀─ SSE playback.state (account) ◀─ session polls ClientRenderer.status():
                                     the last report, moved on by the time since
```

1. A window that allows it opens its event stream with its **client id**
   (`/stream?clientId=k1`, a random id kept in IndexedDB) and says who it is:
   `PUT /api/playback/clients/k1` with its name, kind and the formats its
   browser plays (`canPlayType`).
2. The server adds the target `jsmusicdb:k1` and tells that account's
   windows (`playback.target-added`). It removes it 30 seconds after the
   window's last event stream closed, so a reload or a short network gap
   doesn't drop it. A window that closes, or turns the setting off, goes
   at once or within those 30 seconds. The window registers again every
   20 seconds (8.3.0: at least every 30), so one that drops off the network
   without closing its stream (lost Wi-Fi, a suspended laptop) goes after
   90 seconds without a registration or report. Commands to it fail after
   5 seconds meanwhile.
3. A controller loads a track as on a TV. The session calls
   `ClientRenderer.load`, which sends `playback.command` with a `requestId`
   to window k1 only, and waits up to 5 seconds for the answer.
4. The window plays it and answers with a report: the result of the command
   and its state (transport, position, duration; positions in the track, also
   for a track of a cue sheet, as Now playing shows them). It reports again when its
   state changes, and every 5 seconds while it plays.
5. The session polls `status()` every second as for any renderer; for a
   window that is the last report, with the position moved on by the time
   since. Ends and the play log work as they do on a TV. The window moves
   on to the next track by itself; when its report names the track the
   server had next, the server follows without loading it again.

## The spec (8.2.0)

- `PlaybackTargetType`: adds `jsmusicdb`. `PlaybackTarget` gets `kind`
  (`computer` or `phone`), for the icon; left out for other types.
- `GET /stream?clientId=…`: ties the stream to a window.
- `PUT /api/playback/clients/{clientId}`: `{ name, kind, formats }`, from a
  window that allows being controlled; `DELETE` when it stops allowing it.
  Only for a client id with an open stream of the same account.
- `POST /api/playback/clients/{clientId}/reports`:
  `{ requestId?, error?: { code, message }, state: { transport, positionMs?, durationMs?, trackId? } }`.
- SSE `playback.command`, to that window only:
  `{ requestId, type: load | play | pause | stop | seek, from, … }`. `load`
  has the media token, the track id, the position and whether to start;
  `from` is the name of the window that sent it, for the pill.
- Every `/targets/{id}/…` call may carry `X-Client-Name`, the sending
  window's name (URL-encoded); a call without it is _another device_.
- A report with `error.code` `TAKEN_OVER` ends the session: the server
  publishes `playback.state` with `transport: stopped` and
  `reason: TAKEN_OVER`, and the controller goes back to _This device_.
- `GET /api/playback/targets`: a `jsmusicdb` target only for its account.
  Every `/targets/{id}/…` call on one checks the account as well (`404`
  otherwise, as if it weren't there).
- The rest is unchanged: a `jsmusicdb` target has no volume control (the
  window's own), and `formats` from its browser.

## The spec (8.3.0)

- Every `/targets/{id}/…` call may carry `X-Client-Id`, the sending
  window's client id; the command carries it as `fromTargetId`
  (`jsmusicdb:<id>`), so the window doesn't offer to play on the window
  that plays on it.
- `playlist` (`{ name?, trackIds, index }`, at most 10,000 ids in play
  order) on load and on `PUT …/next`: the controller's whole playlist, for
  a `jsmusicdb` target. A new command type `next` hands the window new
  upcoming tracks (and playlist) without touching the track that plays.
- A window renews its registration at least every 30 seconds; the server
  removes one it hasn't heard from in 90 seconds.

## node-mp3stream

| Module                            | What it does                                                                                                                                                                                                                        |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/modules/sseClients.ts`       | Keeps each stream's client id next to its account; `hasClientStream` and `sendToClient(clientId, account, …)`.                                                                                                                      |
| `src/modules/playback/client.ts`  | `ClientRenderer`: commands as `playback.command`, waiting for the report with the same `requestId`; `status()` from the last report, moved on by the time since; `start()` loads in one command; positions in the track; no volume. |
| `src/modules/playback/service.ts` | Targets of an account: the devices for everyone, plus that account's windows, registered and removed 30 seconds after their last stream closes; not touched by discovery rounds. A window's events go to its account only.          |
| `src/app.ts`                      | The two `clients` routes, `clientId` on the event stream, and the account check on `jsmusicdb` targets.                                                                                                                             |

Media tokens: a window's token is a renderer's (it ends 15 minutes after its
last request, or at the next load), and its URL is only the path,
`/api/media/<token>`. The session uses a renderer's optional `start()` where
it has one: one command in place of load, play and seek.

## JSMusicDB

### Being a target

- `ReceiverService` (`src/services/receiver-service.ts`): the client id, the
  name and kind, the setting; only in the installed app (a tab does
  nothing of this); registers when the event stream is open and the
  setting is on; takes `playback.command` events from the header's
  stream.
- A command plays through the player as a playlist of its own type
  (`remote`): the track from the collection, the upcoming ones as the
  command says. The player bar and Now playing show it as usual, with
  the pill _From Android phone_ (the name of the window that sent the last
  command; _another device_ without one) with an × at its end; the player doesn't scrobble it
  and doesn't remember it as the playlist to resume.
- The × takes over: the track plays on from where it is as the window's own
  playlist (scrobbled, remembered), and the window reports `TAKEN_OVER` so
  the server ends the session and the controller lets go. Next, Previous
  and Play on in the window do the same; starting something else there
  lets go without keeping the track. After the controller stopped, the
  track becomes the window's own once it is played there.
- At the end of a track the window plays on through the playlist it got,
  gapless, as for its own music (8.3.0): the whole playlist when the
  controller sends it, else the next few. It stops after the last one. A
  `next` command changes what follows without touching the track.
- It registers again every 20 seconds while its stream is open.
- A track sent while nothing plays there shows the player first (it is
  only there while something plays), without restoring the window's own
  playlist, and waits up to 4 seconds for it.
- Play on doesn't offer the device that plays on it (_Plays on this
  device_) while connected: picking it would make each play on the other.
  Only a track (`load`) connects; a late `next` after a disconnect is
  ignored, and a late play, pause or seek is answered `TAKEN_OVER`. The
  controller sends stop to a JSMusicDB app also after its last track, so
  _This device_ always disconnects it.
- A window that plays on a TV plays a command here: it switches to _This
  device_ first.
- Reports go to the server on each change of state and every 5 seconds while
  playing, from the player's own events.
- Autoplay: a window the user hasn't touched may not start sound. The
  installed app on a computer usually may; where the browser refuses, the
  window reports `AUTOPLAY_BLOCKED`, and the controller says _Click in
  JSMusicDB on Desktop once to allow sound there_.

### Preferences

Preferences › Playback, a group _Play on_, in the installed app only: _Play
here from other devices_ (on by default) and _This device's name_. A tab
shows neither.

### Controlling one

- `TargetsService` lists `jsmusicdb` targets with the rest, without the
  window's own client id, and only in the installed app: a tab leaves them
  out (done, with being a target: else the app lists itself).
- Play on shows a computer or a phone icon by the target's `kind`, and the
  same reasons for what it can't play.
- `RemoteOutput` sends `X-Client-Name` and `X-Client-Id` with its calls,
  and lets go on `TAKEN_OVER`: back to _This device_, paused at the
  position. To a `jsmusicdb` target it sends the whole playlist in play
  order with the load, and again when it changed.

## Order of work

1. **Spec 8.2.0**: done: `ClientId`, `ClientKind`,
   `PlaybackClientRegistration`, `PlaybackClientReport`,
   `PlaybackCommandEventData` (`load` carries `mediaPath`, `trackId`,
   `segment`, `next` ids, `positionMs`, `autoplay`), `reason` on
   `PlaybackStateEventData`, the errors `AUTOPLAY_BLOCKED` and `TAKEN_OVER`.
2. **node-mp3stream**: done: client ids on the event stream, the windows in
   `PlaybackService`, `ClientRenderer`, the account check, `X-Client-Name`
   (also allowed by CORS), unit tests with a fake window and an HTTP test of
   the whole loop.
3. **JSMusicDB, being a target**: done: `ReceiverService`, the `remote`
   playlist, reports, the pill with its ×, the settings, the list without
   the window itself. Plugins see `target.type` `jsmusicdb` (API 5.2).
4. **JSMusicDB, controlling one**: done: `X-Client-Name` from the device's
   name (the app only), letting go on `TAKEN_OVER` (scrobbling the log,
   a toast, back to _This device_ paused), a phone or computer icon by
   `kind`, and a toast for `AUTOPLAY_BLOCKED`. Tried between two real
   devices: works, except that the controller could be picked in turn.
5. **Spec 8.3.0, node-mp3stream, JSMusicDB**: built: `X-Client-Id` and
   `fromTargetId` (the controller can't be picked), the whole playlist and
   the `next` command, the window moving on by itself with the next track
   preloaded and the server following it, renewing every 20 seconds and
   the server's 90 second sweep. Still to do: trying it between two real
   devices.

## Tests

- **node-mp3stream**: a fake window (an event stream reader that answers
  commands with reports): load, play, pause, seek, stop, the next track,
  the log; a second account sees and controls nothing; the target goes 30
  seconds after its stream; a command without an answer is a timeout.
- **JSMusicDB**: `ReceiverService` with a fake stream: registering, a
  command playing through the player, reports, no scrobble, taking over
  with the × and by playing something else; the controller letting go;
  the pill and the ×; the setting only in the installed app; Play on
  without itself, and without app windows in a tab.

## Documentation

- node-mp3stream README: remote playback lists other JSMusicDB windows.
- JSMusicDB `docs/DOMAIN.md`: _client id_, a _jsmusicdb_ target.
- The changelog, and the site's Play on section.

## Open questions

None at the moment.

## Left from remote playback

- Make the JSMusicDB Cast receiver (app `9217E5EF`) node-mp3stream's
  default. It is published, and Google's app lookup
  (`clients3.google.com/cast/chromecast/device/app?a=9217E5EF`) serves it,
  but 30 minutes after publishing the Google TV Streamer still answered
  `NOT_FOUND`: to try again after a reboot of the TV.
- Seeking in a long file on a real Cast device.
- Safari on iOS may not start the silent loop.
- Nice to have: ReplayGain on the Cast receiver.
- Later: gapless; transcoding for formats a device can't play.
