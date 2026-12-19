# Plugins

Features that moved out of the app, or that never were in it, as plugins. Each
page describes what the feature does, what the plugin does or should do, and
what it needs from the plugin host. The host itself is described in the
[plugin plan](../PLUGINS-PLAN.md), and how to write a plugin in
[PLUGINS.md](../PLUGINS.md).

| Plugin                                    | What it does                                                                                   | Status                                                                                                                                                           |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Biography](biography.md)                 | A button on the artist and album pages that opens their biography in a dialog.                 | [Built](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/biography)                                                                           |
| [Manual scrobbling](manual-scrobbling.md) | Saves Last.fm scrobbles and ListenBrainz listens on the device and sends them when you choose. | [Built](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/manual-scrobbling); removed from the app after 4.5.1                                 |
| [Listening history](history.md)           | What you listened to last week, last month or last year, from Last.fm or ListenBrainz.         | [Built](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/history); still in the app as well, [until it is removed](../HISTORY-PLUGIN-PLAN.md) |
| [Lyrics](lyrics.md)                       | The lyrics of the playing track over the album art, karaoke style when timed.                  | Idea                                                                                                                                                             |

The built plugins are in the [jsmusicdb-plugins](https://github.com/lucienimmink/jsmusicdb-plugins)
repository, which also has plugins without a page here: hello-world and
starter (examples), webhook-scrobbler and loudness.
