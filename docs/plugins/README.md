# Plugins

Features that moved out of the app, or that never were in it, as plugins, and
two examples to write your own from. Each page describes what the plugin does
or should do, and what it needs from the plugin host. How to write a plugin is
in [PLUGINS.md](../PLUGINS.md).

| Plugin                                    | What it does                                                                                   | Status                                                                                                                           |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| [Biography](biography.md)                 | A button on the artist and album pages that opens their biography in a dialog.                 | [Built](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/biography)                                           |
| [Manual scrobbling](manual-scrobbling.md) | Saves Last.fm scrobbles and ListenBrainz listens on the device and sends them when you choose. | [Built](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/manual-scrobbling); removed from the app after 4.5.1 |
| [Listening history](history.md)           | What you listened to last week, last month or last year, from Last.fm or ListenBrainz.         | [Built](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/history); removed from the app after 4.11            |
| [Loudness](loudness.md)                   | A Now playing button that turns a loudness curve on and off.                                   | [Built](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/loudness)                                            |
| [Webhook scrobbler](webhook-scrobbler.md) | Sends every scrobble to a URL of your own as JSON.                                             | [Built](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/webhook-scrobbler)                                   |
| [Starter](starter.md)                     | A page, a home panel, a button, settings and storage, to copy from.                            | [Built](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/starter); example                                    |
| [Hello world](hello-world.md)             | The smallest plugin, to start your own from.                                                   | [Built](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/hello-world); example                                |
| [Lyrics](lyrics.md)                       | The lyrics of the playing track over the album art, karaoke style when timed.                  | Planned ([plan](../LYRICS-PLUGIN-PLAN.md))                                                                                       |

The built plugins are in the [jsmusicdb-plugins](https://github.com/lucienimmink/jsmusicdb-plugins)
repository.
