# Lyrics

**Status:** built as a plugin, in the
[jsmusicdb-plugins](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/lyrics)
repository, for JSMusicDB 4.13 and newer. This page is the design it started
from; the [plan](../LYRICS-PLUGIN-PLAN.md) says where it differs, and its README
how it works now. Not built: lyrics from the server, word timings, and lyrics
in the album art overlay.

Shows the lyrics of the playing track over Now playing and the album art
overlay. When the lyrics carry timings, it shows them karaoke style: the line
being sung is highlighted and the text scrolls along with the music. Without
timings it shows the plain text to scroll through yourself.

## Where the lyrics come from

The plugin tries these in order and uses the first that has the track:

1. **A sidecar file on the server**: `Track Name.lrc` next to the audio file,
   the format most players and taggers write. node-mp3stream would serve it.
2. **Lyrics in the file's tags**: `USLT` (plain) or `SYLT` (synced) in MP3,
   `LYRICS` in FLAC and Ogg, `©lyr` in M4A. node-mp3stream would read them
   when it scans and serve them on request.
3. **[LRCLIB](https://lrclib.net)**, a free lyrics database with no key:
   `GET /api/get?artist_name=…&track_name=…&album_name=…&duration=…`. It
   answers with `plainLyrics`, `syncedLyrics` (LRC) and an `instrumental`
   flag. The duration has to be within two seconds, so the plugin sends the
   track's own length and a live version does not get the album lyrics.

Sources 1 and 2 need node-mp3stream to change, so the first version can
start with LRCLIB alone. Sending artist and title to LRCLIB tells it what you
are listening to: the plugin says so in its description, and a setting turns
outside lookups off.

### Synced lyrics

Synced lyrics are in LRC: a time in front of each line.

```text
[00:12.40]Hold on to the line
[00:15.85]Through the dark and the cold
```

Enhanced LRC also times each word (`<00:12.40>Hold <00:12.71>on …`). The
plugin uses word timings when they are there, and line timings when not. An
`[offset:…]` tag in the file moves all timings.

## Showing the lyrics

A **Lyrics** button on Now playing and in the album art overlay, from the
`nowPlayingActions` extension point. It toggles the lyrics over the album art.
The button is only there when the track has lyrics, or while the plugin is
still looking. When nothing is found, the button goes and a toast says
"No lyrics for this track".

### Plain lyrics

The text sits over the album art on a dimmed, blurred backdrop
(`backdrop-filter`), centred, in the size from the settings. It scrolls by
hand and starts at the top for each track.

### Karaoke

- One line at a time is the current line: full colour and slightly larger.
  The lines before it fade out, the lines after it are dimmed.
- The current line stays in the middle of the view. Moving to the next line
  scrolls smoothly, or jumps when the system asks for less motion.
- With word timings, each word fills with the accent colour from left to
  right while it is sung.
- Choosing a line seeks to it.
- Scrolling by hand stops the following for a few seconds, then it catches
  up again, as in other players.
- Pausing stops the highlight where it is. A seek moves it at once.
- Gaps of more than a few seconds, such as an intro or a solo, show three
  dots that fill up until the next line.

**CSS over JS.** The script only works out which line and word are current
and sets that once per change: `data-current` on the line, and on each word
its start and length as custom properties. The fill, fades, size change and
the dots are CSS transitions and animations driven by those values. While
paused the host's `playback-state` sets `animation-play-state: paused`, so
the word fill does not need a timer of its own. Scrolling the current line to
the middle uses `scrollIntoView({ block: 'center' })` and CSS
`scroll-behavior`, which follows `prefers-reduced-motion`.

### Accessibility

- The lyrics are a normal, readable list for screen readers. The current
  line is marked with `aria-current`, but it is not announced on every
  change: that would talk over the music.
- The text keeps its contrast against the backdrop in light and dark, and in
  every accent colour.
- Escape or the button closes the lyrics again.

## Settings

| Key        | Type    | Title                                    | Default |
| ---------- | ------- | ---------------------------------------- | ------- |
| `karaoke`  | boolean | Follow along with synced lyrics          | On      |
| `fontSize` | number  | Text size (12 to 32)                     | 18      |
| `offset`   | number  | Timing offset in ms, for lyrics that lag | 0       |
| `online`   | boolean | Look up lyrics online (LRCLIB)           | On      |
| `autoShow` | boolean | Show lyrics when Now playing opens       | Off     |

Found lyrics are kept in plugin storage by track id, so they work offline and
are not fetched twice. A "not found" is kept for a week, then tried again.

## The manifest

```json
{
  "id": "lyrics",
  "name": "Lyrics",
  "version": "1.0.0",
  "description": "Shows the lyrics of the playing track, karaoke style when they are timed. Looks up lyrics on lrclib.net.",
  "jsmusicdb": "^4.6",
  "entry": "index.js",
  "permissions": [
    "playback:read",
    "playback:control",
    "server:lyrics",
    "network:lrclib.net"
  ],
  "contributes": {
    "nowPlayingActions": [{ "id": "show-lyrics", "title": "Lyrics" }],
    "nowPlayingOverlays": [{ "id": "lyrics" }],
    "settings": [
      {
        "key": "karaoke",
        "type": "boolean",
        "title": "Follow along with synced lyrics",
        "default": true
      },
      {
        "key": "fontSize",
        "type": "number",
        "title": "Text size",
        "min": 12,
        "max": 32,
        "default": 18
      },
      {
        "key": "offset",
        "type": "number",
        "title": "Timing offset (ms)",
        "min": -5000,
        "max": 5000,
        "default": 0
      },
      {
        "key": "online",
        "type": "boolean",
        "title": "Look up lyrics online",
        "default": true
      },
      {
        "key": "autoShow",
        "type": "boolean",
        "title": "Show lyrics when Now playing opens",
        "default": false
      }
    ]
  }
}
```

## What the host API needs

- **An overlay slot over the album art**: a new `nowPlayingOverlays`
  extension point, on Now playing and in the album art overlay. The plugin
  renders into it; the host sizes it to the art and closes it on Escape.
- **A precise playback position.** The plan's `progress` event is throttled,
  and the app now updates its own bars once a second. That is too coarse for
  karaoke. The host should offer the current time on request
  (`host.playback.currentTime()`), or `progress` at the audio element's
  `timeupdate` rate for plugins that ask for it, together with
  `playback-state` and a `seek` event, so the plugin can time its CSS
  animations from them.
- **The seek command**, for choosing a line. It is in the plan already.
- **The track's file path or id and length**, in the `track-change` payload,
  for the sidecar file and for LRCLIB's duration match.
- **Lyrics from node-mp3stream**, for sources 1 and 2: something like
  `GET /api/lyrics/{trackId}` answering `{ synced?, plain? }`, behind a
  `server:lyrics` permission so the plugin never handles the access token.
- **Showing and hiding an action**, so the Lyrics button can go away when a
  track has no lyrics.
