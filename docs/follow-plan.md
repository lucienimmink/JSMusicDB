# Follow what plays on another device

Status: spec 8.7.0, node-mp3stream 8.5.0 and steps 3 to 5 (telling, following and
choosing music) built; the slim bar (step 6) and the rest of the docs not. Covers the API spec
(node-mp3stream-openapi-spec), node-mp3stream and JSMusicDB. Builds on Play
on between JSMusicDB apps, whose plan is in
`api-spec/play-on-jsmusicdb-plan.md`.

## Why

Play on sends music **from** the phone to the desktop. It doesn't work the
other way around: when the desktop plays something of its own, the phone can't
see what it is, pause it or skip a track. Choosing the desktop under Play on
replaces its music with the phone's.

Following turns that around. The phone shows what the desktop plays, with its
queue and position, and controls it. The desktop goes on as if someone pressed
its own buttons.

## Decisions

| Question                  | Decision                                                                                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Whose music is it         | **The device that plays.** It keeps its playlist, remembers it, scrobbles it and picks what follows. Nothing changes there when a phone starts or stops following. |
| What a command does       | **The same as the button on the device itself.** Next on the phone is Next on the desktop, so radio, continuous play and shuffle keep working.                     |
| Who can follow            | **The installed app, same account**, as for Play on. Several devices can follow the same one.                                                                      |
| Permission                | **The existing setting**, _Play here from other devices_. Off means that others neither see nor control what plays.                                                |
| Music of the follower     | **Paused and kept.** Following doesn't touch its playlist or position; after following it is back, paused.                                                         |
| Starting an album         | **It plays on the device that is followed**, as a remote should. It becomes that device's own music.                                                               |
| Stopping                  | An × on the player bar, as on the pill of Play on. **The music on the other device plays on.** Following also stops when that device goes away.                    |
| Device that plays on a TV | **Works too.** When the desktop plays on a TV, following the desktop shows and controls that.                                                                      |
| After a restart           | **Not remembered.** The app opens with its own music.                                                                                                              |

### Why not extend Play on

The phone could also take over the running session: fetch the playlist and
become its controller. That reuses more code, but then the phone owns the
music. It scrobbles, it decides what comes next, only one phone can do it, and
choosing _This device_ stops the music on the desktop. That is moving music,
not following it.

## How it works

```
desktop (plays)                 node-mp3stream                phone (follows)
 PUT …/clients/k1/now-playing ─▶ keeps the latest ── SSE ───▶ shows it
                                                 ◀── GET …/now-playing (with queue)
 carries it out ◀── SSE ──────── to window k1 only ◀───────── POST …/remote
 PUT …/now-playing ────────────▶ ─────────────────── SSE ───▶ shows the result
```

1. Each app that allows it tells the server what it plays: when the track, the
   queue, play/pause or shuffle changes, after a seek, and every 30 seconds
   while it plays, to correct drift. Between those the follower moves the
   position on by itself.
2. The server keeps the latest in memory, sends it to the account's other
   windows, and forgets it when the window goes.
3. The queue can be long, so it is only sent when it changes. It has a
   `revision`; the event carries the revision, and a follower fetches the queue
   when it has another one.
4. A command goes through the server to that one window. The window answers with
   the report it already uses for Play on. The follower shows the new state once
   it comes in as an event.

An app that is following tells the server that it plays nothing, so two devices
can't follow each other in a circle.

## API spec

Version 8.7.0. Everything is additive.

- `PUT /api/playback/clients/{clientId}/now-playing`, from the window that
  plays (`PlaybackNowPlaying`):
  - `transport`, `trackId?`, `positionMs?`, `durationMs?`, `shuffled?`;
  - `title?` and `artist?`, for a dropped file, which has no track in the
    collection;
  - `revision?` and `index?`, and `queue?` when it changed (`name?`,
    `trackIds`, at most 10,000).
  - `409 QUEUE_CHANGED` when the server doesn't have the queue of that
    revision: the window sends it again with `queue`.
- `GET /api/playback/targets/{targetId}/now-playing`: the latest, with the
  queue. `404` for another account's window, or one that plays nothing.
- `GET /api/playback/targets`: a `jsmusicdb` target has `nowPlaying` while it
  plays something, so an app that opens knows at once what it can follow.
- `POST /api/playback/targets/{targetId}/remote`: one command, see below.
- SSE `playback.now-playing`, to the account: as the `PUT`, without the queue.
- SSE `playback.remote`, to the window that is followed: `requestId`, `from?`
  and the `command`.

| Command                             | With                |
| ----------------------------------- | ------------------- |
| `play`, `pause`, `next`, `previous` |                     |
| `seek`                              | `positionMs`        |
| `shuffle`                           | `shuffled`          |
| `jump`: another track in the queue  | `index`, `revision` |
| `start`: other music                | `playlist`          |

`jump` with an old `revision` is refused with `QUEUE_CHANGED`, so a tap never plays the wrong track
when the queue has just changed.

Separate endpoints and events, rather than new fields and command types in
those of Play on, for two reasons: `playback.command` already has a `next` that
means something else (the upcoming tracks changed), and an older server refuses
a registration with fields it doesn't know. Old and new versions work together:
an older server answers `404`, and the app leaves following out; an older app
never says what it plays, so it is never offered.

## node-mp3stream

- `src/playback/service.ts`: the latest now-playing on the window's entry, next
  to its session, not in it: `PlaybackSession` doesn't change. Removed with the
  window, by the existing grace period and sweep. The account check of `#find`
  applies.
- `src/playback/client.ts`: sending a command and waiting for its answer is
  there already (`#command`); it gets a second event name. The answers to these
  commands must not touch the state that the session of Play on polls.
- `src/routes/playback.ts`: the three routes.

## JSMusicDB

### The device that plays

- `ReceiverService` publishes what plays. Today `changed()` returns when no
  device controls this one; publishing goes beside that, not through it.
- After the event stream reconnects, it registers first and then publishes
  everything again, queue included: the server may have restarted.
- `playback.remote` goes to the player's normal actions. It doesn't set
  `controlledBy`, so there is no pill and scrobbling stays on.
- `play` and `pause` are explicit: with a toggle, two followers, or a late
  answer, would undo each other.
- `start` finds the tracks in the collection as `_remoteTracks` does, and makes
  them the device's own playlist.
- While another device plays here through Play on, this one says that it plays
  nothing: the music is that device's, and that one can be followed.

### The device that follows

- A new `FollowService`: which devices play something, which one is followed,
  its state and queue, and sending commands.
- A new `<lit-follow-player>`, shown in place of `<lit-player>` while following.
  It attaches to `PlayerService` as its `PlayerController` and publishes the same
  events. Now playing, track rows and shortcuts then work without knowing about
  it, and `player.ts` (1,400 lines) gets no third way to play.
- `getCurrentPlaylist()` and `setCurrentPlaylist()` use the followed queue while
  following, as they do for a dropped playlist. The stored playlist stays as it
  is. Starting music becomes `jump` for the same queue, and `start` for another.
- The lock screen shows the track with working buttons, through the
  `SilentLoop` that Play on uses.
- After sleep or a reconnect it fetches the state again.
- Loving a track works as it does here: it belongs to the account. The
  visualizers, equalizer and volume don't apply, as for Play on.

### Where to find it

- **Play on** gets a second group, _Playing on other devices_: the device with
  the track under it. Choosing it follows. The first group keeps sending music,
  so the two are never confused.
- **Nothing plays here**: then there is no player bar, and so no Play on. While
  another device plays, a slim bar takes its place: _Desktop plays Souvenirs_
  with a _Follow_ button. This is the most common case: phone in hand, music
  already on.
- **While following**, the player bar and Now playing show _On Desktop_ with
  an ×.

## Steps

Each step works on its own and can be released.

1. **Spec 8.7.0**: written. The generated types in both repositories follow once
   it is committed, as they name its commit.
2. **node-mp3stream**: the routes, the events and the tests.
3. **JSMusicDB, telling**: the app publishes what it plays and carries out
   commands. To check with `curl`, before there is any interface.
4. **JSMusicDB, following**: `FollowService`, `<lit-follow-player>` and the group
   in Play on, with play, pause, next, previous, seek and shuffle.
5. **JSMusicDB, choosing music**: the queue in Now playing, `jump` and `start`.
6. **The slim bar** when nothing plays here.
7. **Docs**: changelog, `DOMAIN.md` (_following_), `SSE.md`, `EVENTS.md`, the
   server's README and the website's Play on page.

## Tests

- **Server**: the latest state wins; the queue only on a new revision; another
  account sees and controls nothing; it is gone with the window; a command
  without an answer times out; a session of Play on isn't disturbed.
- **The device that plays**: publishes on each change and not on every
  `timeupdate`; a remote Next still scrobbles here; radio goes on; nothing is
  published with the setting off or in a tab.
- **The device that follows**: its own playlist and position are untouched
  afterwards; it doesn't scrobble; an old revision is fetched again; it stops
  when the device goes.
- **By hand, on two real devices**: the lock screen, a phone that wakes after ten
  minutes, a server restart, and lost Wi-Fi.

## To try first

- How long a **paused** desktop app in the background stays registered. It has
  to register at least every 90 seconds, and browsers slow down timers in the
  background. If it drops out, a paused device can't be resumed from the phone.
- Whether Play from the phone is allowed to start sound on a desktop app that
  wasn't clicked since it opened. If not, the existing message _Click in
  JSMusicDB on Desktop once_ shows. In a Chromium window that wasn't clicked
  it isn't, and the server answers `AUTOPLAY_BLOCKED`; still to try with the
  installed app.

## Limits

- The app must be open on the device that plays; following can't start it.
- Dropped files show with their title, but can't be chosen from the queue.
- Queue on an album doesn't add to the playlist of the followed device, and says
  so: that needs one more command.
- Music started with `start` is a plain playlist: it stops at the end, also when
  continuous play is on.

## Not in this plan

- **Volume.** Small, and a good next step: one more command, and `volume` in
  what the app publishes.
- **Moving the music to the phone** and playing on there. The queue and position
  are there once this is built.
- Following a TV or speaker that another phone plays on.
- Browser tabs.

## Decided

- An album chosen while following plays on the other device.
- The slim bar shows by itself when nothing plays here and another device does.
