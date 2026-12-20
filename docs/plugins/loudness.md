# Loudness

**Status:** built as a plugin, in the
[jsmusicdb-plugins](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/loudness)
repository, for JSMusicDB 4.9 and newer, the first with the equalizer. This page says what it does and which parts of the
[plugin API](../PLUGINS.md) it uses; its README says how it works now.

Adds a button to Now playing that turns a loudness curve on and off: more bass
and treble for listening quietly, like the loudness button on an amplifier.
It is also the example of the [equalizer API](../PLUGINS.md).

## What it does

Choosing _Loudness_ on Now playing switches between two states, with a
notification each time:

- **On:** the equalizer plays the plugin's own preset. The plugin first
  remembers which preset was active, or that the equalizer was off.
- **Off:** the earlier preset comes back. When the equalizer was off before,
  or the earlier preset has been deleted since, the equalizer goes to _Flat_
  and turns off.

## The preset

| Band       | Frequency | Gain  | Q   |
| ---------- | --------- | ----- | --- |
| Low shelf  | 100 Hz    | +6 dB | 0.7 |
| High shelf | 10 kHz    | +3 dB | 0.7 |

The automatic preamp is on, to keep the boost from clipping.

The plugin saves the preset, _Loudness_, the first time you turn it on. From
then on it is in Preferences › Playback › Equalizer, where you can change its
bands; the plugin keeps your changes. If you delete it, the plugin saves the
original again the next time you turn loudness on.

## Settings

None. The bands are edited in the equalizer itself.

## Storage

Two keys in plugin storage, on this device: `preset`, the id of its own
preset, and `before`, the id of the preset to go back to, empty when the
equalizer was off.

## The manifest

```json
{
  "id": "loudness",
  "name": "Loudness",
  "version": "1.0.0",
  "description": "A Now playing button that turns a loudness curve on and off: more bass and treble for listening quietly. An example of the equalizer API.",
  "author": "Lucien Immink",
  "homepage": "https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/loudness",
  "jsmusicdb": "^4.9",
  "entry": "index.js",
  "permissions": ["equalizer:write"],
  "contributes": {
    "nowPlayingActions": [{ "id": "toggle", "title": "Loudness" }]
  }
}
```

## What it uses from the host API

- **`host.nowPlayingActions.define`** for the button.
- **`host.equalizer`** to list, save and activate presets and to turn the
  equalizer on or off, with the `equalizer:write` permission.
- **`host.storage`** for the two ids.
- **`host.notify`** for _Loudness on_ and _Loudness off_.
