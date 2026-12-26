# Hello world

**Status:** no longer a plugin of its own in the
[jsmusicdb-plugins](https://github.com/lucienimmink/jsmusicdb-plugins) repository. Its
[step-by-step guide](https://github.com/lucienimmink/jsmusicdb-plugins#your-first-plugin-step-by-step)
makes the same plugin. This page says what it does and which parts of the
[plugin API](../PLUGINS.md) it uses.

The smallest plugin there is, and the one to start from when you write your
own. It shows up in Preferences › Plugins with one switch and does nothing
else. The
[step-by-step guide](https://github.com/lucienimmink/jsmusicdb-plugins#your-first-plugin-step-by-step)
in the plugins repository walks through it file by file.

For an example with a page, a home panel and a button, see
[Starter](starter.md).

## What it does

When it is turned on, it writes its name and version to the browser's console.
It adds nothing to the app, stores nothing and sends nothing.

## Settings

| Key       | Type    | Title          | Default |
| --------- | ------- | -------------- | ------- |
| `example` | boolean | Example switch | Off     |

The switch only shows how a setting looks: no code reads it. The app draws it
from the manifest, so a settings row needs no code of its own.

## The manifest

```json
{
  "id": "hello-world",
  "name": "Hello world",
  "version": "1.0.0",
  "description": "The smallest plugin: it shows up in Preferences › Plugins with one switch, and does nothing else.",
  "author": "Lucien Immink",
  "homepage": "https://github.com/lucienimmink/jsmusicdb-plugins",
  "jsmusicdb": "^4.7",
  "entry": "index.js",
  "icon": "icon.svg",
  "contributes": {
    "settings": [
      {
        "type": "boolean",
        "key": "example",
        "title": "Example switch",
        "subtitle": "Shows how a setting looks. It does nothing yet.",
        "default": false
      }
    ]
  }
}
```

It asks for no permissions, as it reads nothing from the app.

## What it uses from the host API

- **`activate(host)`**, the one function a plugin must export.
- **`host.plugin`**, for its own name and version.
- **`contributes.settings`** in the manifest. A comment in the code shows how
  to read the switch with `host.settings.get` and follow its changes with
  `host.settings.on`.
