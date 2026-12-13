# Manual scrobbling

**Status:** removed from the app after 4.5.1, waiting to come back as a
plugin.

This page describes what the built-in feature did, so it can be rebuilt as a
plugin once the [plugin host](../PLUGINS-PLAN.md) exists. It also lists what
the host API needs before that can happen.

## What it did

Manual scrobbling held Last.fm scrobbles back. With it on, a played track was
saved on the device instead of being sent to Last.fm. It was meant for
listening without a connection, or for checking your history before it went
to Last.fm.

- **The setting.** Preferences › Accounts had a _Scrobbling_ group with a
  _Manual scrobbling_ switch: "Save Last.fm scrobbles to send later instead
  of right away". It was the `manualScrobble` setting, off by default, stored
  with the other settings.
- **When a track counted.** The same rule as every scrobble, decided by the
  player: a track longer than 30 seconds, after half its length or four
  minutes, whichever came first. Nothing about that rule changed with the
  switch on.
- **What was saved.** In `scrobbleTrack()` (`src/utils/lastfm.ts`), when the
  setting was on and a Last.fm account was linked, the track was added to the
  front of a list instead of being sent with `track.scrobble`:

  ```json
  {
    "artist": "Dream Theater",
    "album": "A Dramatic Turn of Events",
    "track": "On the Backs of Angels",
    "timestamp": "1765620000"
  }
  ```

  `artist` is the track artist, not the album artist. `timestamp` is the time
  of the scrobble in seconds since the epoch (UTC), as a string, the form
  `track.scrobble` expects.

- **Where it was saved.** IndexedDB, through `idb-keyval`, under the key
  `scrobble-cache`, newest first. The list had no size limit.
- **What it showed.** When the list was not empty, the _Scrobbling_ group
  showed a _Saved scrobbles_ row: "N tracks waiting to be sent". The old
  address `/scrobble-cache` opened Preferences on Accounts.
- **What it left alone.** ListenBrainz still got every listen at once.
  "Now playing" was still announced to Last.fm. Loving a track still went
  straight to Last.fm.

## What it did not do

The app never sent the saved scrobbles. There was no button to send or clear
them, and turning the switch off did not send them either. The list only
grew. Its count in Preferences was all you could see. A plugin should finish
the job.

Devices that used the feature still have the list under `scrobble-cache` in
IndexedDB. The app no longer reads or removes it, so the plugin can offer to
import it.

## The plugin

A plugin with the id `manual-scrobbling`.

```json
{
  "id": "manual-scrobbling",
  "name": "Manual scrobbling",
  "version": "1.0.0",
  "description": "Save Last.fm scrobbles on this device and send them when you choose.",
  "jsmusicdb": "^4.6",
  "entry": "index.js",
  "permissions": ["playback:read", "lastfm:scrobble"],
  "contributes": {
    "settings": [
      {
        "key": "enabled",
        "type": "boolean",
        "title": "Manual scrobbling",
        "subtitle": "Save Last.fm scrobbles to send later instead of right away",
        "default": true
      }
    ],
    "settingsPages": [{ "id": "saved", "title": "Saved scrobbles" }]
  }
}
```

It should:

1. **Hold back Last.fm scrobbles** while `enabled` is on. It listens to the
   `scrobble` event, keeps `{ artist, album, track, timestamp }` in plugin
   storage, and stops the app from sending that scrobble to Last.fm. Only
   Last.fm: ListenBrainz keeps working as before.
2. **Show the saved scrobbles** on its settings page: a boxed list, newest
   first, with the track, artist and time. Its row in Preferences › Plugins
   gives the count, as the _Saved scrobbles_ row did.
3. **Send them.** A _Send_ button sends the list to Last.fm in batches of at
   most 50, the most `track.scrobble` takes in one call. It removes each batch
   once Last.fm accepts it and keeps the rest when a call fails. Last.fm
   ignores scrobbles older than 14 days: warn before sending those, and let
   the user drop them.
4. **Remove them.** Remove one scrobble or clear the whole list, with a
   confirmation for clearing.
5. **Import the old list** from the `scrobble-cache` key the first time it
   runs, when that key exists. Then remove the key.

## What the host API needs

The [plugin plan](../PLUGINS-PLAN.md) does not cover this plugin yet:

- **Holding back a scrobble.** The plan says plugins add to the app and do not
  change it. But this plugin has to stop the app's own Last.fm scrobble.
  Options: a `scrobble` event that can be cancelled per service
  (`event.preventDefault('lastfm')`), or a "scrobble handler" contribution
  that the app hands Last.fm scrobbles to instead of sending them.
- **Sending to Last.fm.** Scrobbles are signed with the app's API secret and
  the user's session key. Neither should reach a plugin. The host needs a
  command such as `host.lastfm.scrobble(entries)` that signs and sends a
  batch, behind a `lastfm:scrobble` permission. The webhook scrobbler in the
  plan does not need this. This plugin does.
- **The `settingsPages` extension point**, for the list of saved scrobbles.
  The plan lists it but does not build it first.
- **Reading an old IndexedDB key**, for the import. Plugin storage is
  namespaced, so the host either migrates `scrobble-cache` into the plugin's
  storage when the plugin is installed, or the plugin reads it once by its
  own means.
