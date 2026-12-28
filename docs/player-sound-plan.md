# The app's sound on the DAC player

Status: agreed on 2026-12-28. ReplayGain is in spec 8.9.0, node-mp3stream 8.9.0,
player 0.5.0 and JSMusicDB 5.9.3.
The equalizer and the balance are in the player after 0.5.0, and still to come in
JSMusicDB. A device is one player now, which the app switches between exclusive
and shared: spec 8.10.0. Covers the API spec
(node-mp3stream-openapi-spec), node-mp3stream, JSMusicDB and the player in
jsmusicdb-plugins.

## Why

The player gets from the app which music to play, and nothing about how it
should sound. On a shared device it applies ReplayGain by itself, even with
ReplayGain off in the app. The equalizer and the balance do nothing there.

After this, a player on a shared device sounds as the app does, for as far as
you want that.

## Decisions

| Question                 | Decision                                                                                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Equalizer and balance    | **Off by default, a switch per player.** A preset is often made for one pair of headphones, and sounds wrong on speakers.                         |
| Where the switch is      | **In the app,** next to the equalizer, and kept on that device. The equalizer is there too.                                                       |
| ReplayGain               | **Follows the preference of the app that started the music.** The player keeps choosing between album and track gain, from the collection.        |
| A device of its own      | **Never touched.** It gets every bit as it is, so it doesn't offer any of this.                                                                   |
| Whose settings           | **Those of the app that started the music.** Another app that takes over sends its own.                                                           |
| When the app is closed   | The player keeps the last settings until the music stops.                                                                                         |
| Another JSMusicDB window | **No change:** it plays with its own equalizer, balance and ReplayGain, as now.                                                                   |
| Cast and DLNA            | **No change:** they can't do this.                                                                                                                |
| Older versions           | Each part works with older ones of the others. Without the setting, a shared device keeps ReplayGain on, as it does today.                        |
| Versions                 | A new minor version of all four. The spec's number depends on what comes first: [drop-art-plan.md](drop-art-plan.md) also counts on the next one. |

## What was tried

With mpv 0.41 on Linux, writing to a file, while a tone played:

| Change while it plays                       | Samples lost | Largest jump in the wave |
| ------------------------------------------- | ------------ | ------------------------ |
| None                                        | 0            | 0.00000002               |
| 6 dB softer, at once                        | 0            | 0.025: a small click     |
| 6 dB softer, over 50 ms                     | 0            | 0.002                    |
| One side 6 dB softer, over 50 ms            | 0            | 0.004                    |
| A band 6 dB lower                           | 0            | 0.0003                   |
| A band added, which builds the filters anew | 0            | 0.001                    |

- **There is never a gap**, not even when the filters are built anew.
- **The filters are the app's**: for all eight types of band, at 44.1 and
  96 kHz, what mpv's filters give differs from
  [`coefficients.ts`](../src/utils/eq/coefficients.ts) by less than 1e-14.
  The player needs no filter maths of its own.
- **Not known yet:** how long it takes before a change is heard on a real
  device, how it sounds there, and whether the mpv in the Windows download has
  every filter.

## The API

One schema, `PlaybackSound`:

```yaml
replayGain: true
balance: -0.25 # -1 to 1; left out in the centre
equalizer: # left out when it is off
  preamp: -6.4 # in dB, 0 at most
  bands: # 31 at most, only those that are on
    - { type: low-shelf, frequency: 105, q: 0.7, gain: 5.5 }
```

The limits are those of `EQ_LIMITS` in the app. An automatic preamp goes as the
number it comes to.

- **`sound` in `PlaybackClientRegistration`** and in `PlaybackCapabilities`: the
  player says that it takes this, as `append` does since 8.8.0.
- **`sound` in `LoadMediaRequest`**, so the first note is right.
- **`PUT /api/playback/targets/{targetId}/sound`** for a change while it plays.
  A target without the capability answers `422 UNSUPPORTED_OPERATION`.
- **`sound` in `PlaybackCommandEventData`**: with `load`, and as a command of
  its own.

## node-mp3stream

- Takes `sound` in the registration, and lists it with the target.
- Keeps the last `sound` with the session, and sends it with every `load`: also
  when the server itself starts the next track.
- Any window of the same account may change it, as with `next`: the server
  doesn't check who controls the target. So the app sends it only while it
  controls the target itself.

## The player

- Registers with `sound` only for a shared device. An older server refuses a
  field it doesn't know: then it registers again without it, as the app does for
  `append`.
- Gives each track one chain of filters: gain, bands, balance. The gain is
  ReplayGain and the preamp together. What does nothing is left out, so without
  any of it the track is as it is now.
- Changes values in place, the gain and the balance over 50 ms. Builds the
  filters anew only when a band is added, removed or gets another type.
- The next track may be with mpv already, with the old settings: it is taken out
  and handed over again.
- Checks what comes in: a value out of range is refused and changes nothing. A
  wrong number here is loud.
- Balance works on mono and stereo. Music with more channels stays as it is.

## JSMusicDB

- `RemoteOutput` sends `sound` with a load, and again when the equalizer, the
  balance or ReplayGain changes. While a slider moves, 5 times a second at most,
  and always the last value.
- _Preferences › Playback_ gets a switch under the equalizer while music plays
  on such a player: **Use on Desk**, with "Play with this equalizer and balance
  there too". It is hidden for every other device.
- With that switch off, only ReplayGain is sent.

## In this order

1. **Spec**: the schema, the route and the capability.
2. **node-mp3stream**: after this, nothing changes yet for anyone.
3. **Player**: ReplayGain first, then the equalizer and the balance.
4. **JSMusicDB**: the same order, with the switch last.
5. **Docs**: the player's README and changelog, _Play on_ on the website, which
   says that the equalizer works only where the app plays, and this plan goes.

ReplayGain comes out first, as a release of its own, after the first part of 3
and 4. It fixes what is wrong today, and tries the whole route with one setting.

## How it is tested

- **Player**: with mpv itself, as its tests do now. Every type of band against
  the app's numbers, a change halfway a track without a lost sample, and two
  tracks in a row that both have the new settings.
- **Windows**: the release tries every filter with the mpv in the download.
- **A device of its own**: the test that compares every bit stays, now also with
  a `sound` sent to it.
- **Old and new together**: a new player with an old server, and a new app with
  an old player.
- **By ear**: moving a slider while music plays on a shared device. That one is
  for you.

## Risks

- **A slider may feel slow.** The player has music ready ahead, so a change is
  heard a little later. If it is too slow, a smaller buffer helps, at the cost of
  more risk of a dropout.
- **Too loud.** A preset with a preamp that is too high clips. The app has the
  same, and the automatic preamp prevents it.
