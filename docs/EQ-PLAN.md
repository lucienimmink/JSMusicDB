# Equalizer and Balance Plan

## Goal

Give JSMusicDB a parametric equalizer (PEQ) with presets, and a stereo
balance control.

1. **Parametric equalizer.** Bands work like those in Easy Effects: add a
   band, remove one, and set each band's type, frequency, Q and gain. A
   frequency-response graph shows the result.
2. **Presets.** Keep several named equalizers and pick one. Import presets
   from AutoEQ and Equalizer APO (which is also how PEACE presets come in),
   and export them in the same format.
3. **Balance.** Shift the sound to the left or the right.
4. **Plugins** can read, apply and save equalizer presets.

## Non-goals

- **Volume.** The app has no volume control and gets none. The equalizer's
  preamp only lowers the level to make room for boosts.
- **Per-channel equalizers and speaker routing,** as PEACE has them.
- **Graphic equalizers** (APO's `GraphicEQ`).
- **An AutoEQ search in the app.** That is a plugin's job (see
  [Plugins](#plugins)).

## Decisions

These were open questions in an earlier draft of this plan.

- **Balance, not panning.** Web Audio's `StereoPannerNode` mixes the left
  channel into the right when panned right. A balance control never mixes the
  channels: it turns the far one down, as on an amplifier.
- **Plugins get the equalizer, not the balance.**
- **The visualisers stay before the equalizer.** They show the music, not
  what the equalizer makes of it.
- **Presets are in the first version.**
- **Bands are type, frequency, Q and gain,** as in Easy Effects. There are no
  slope or order fields. Imported filters that use them become one or more
  ordinary bands.
- **Import and export use Equalizer APO's text format only.** That covers
  AutoEQ's `ParametricEQ.txt` and the APO configuration that PEACE writes.
  The `.peace` file format has no published description. Two community
  descriptions disagree on what several of its filter numbers mean, so the
  app does not read or write `.peace` files.
- **Plugins ask for the equalizer in `permissions`:** `equalizer:read` to
  read it, `equalizer:write` to change it too. The manifest schema rejects
  fields it does not know, so a field of its own (`"equalizer": true`) is
  not possible.
- **Flat stays flat.** Changing Flat, such as adding a band, makes a new
  preset, "Custom", from it.

## The audio graph

The player's audio graph (`src/components/player/audio-graph.ts`) is now
the audio element through a gain node to the speakers. It becomes:

```
source ─┬─> gain (ReplayGain + preamp) ─> equalizer bands ─> balance ─> speakers
        └─> visualisers
```

- `AudioGraph` keeps the equalizer and the balance, as it keeps the gain
  now: `setEq(preset | null)` and `setBalance(value)`. When a track at
  another sample rate gets a new `AudioContext`, the graph is built again with
  the same settings.
- **The preamp is part of the gain node.** Its dB are added to the
  ReplayGain dB. Web Audio works in floating point, so nothing clips between
  nodes, only at the speakers. One gain in front of the bands is enough.
- **Off means out of the graph.** An equalizer that is off, and a balance in
  the centre, are disconnected rather than set to do nothing. The sound then
  passes through untouched, and costs nothing.
- **Changes glide.** Values change with `setTargetAtTime`, so moving a
  control does not click. Turning the equalizer on or off, or replacing a
  node, fades the gain out and in around the change.
- **How bands are built:**
  - Shelves are an `IIRFilterNode` with the coefficients the app works out
    itself (see [Bands](#bands)). Web Audio's own shelves have no Q. An
    `IIRFilterNode` cannot change, so a changed shelf is a new node, with the
    fade.
  - All other types are a `BiquadFilterNode`, whose values can glide. Web
    Audio takes Q in dB for its low- and high-pass filters, and as it is for
    the others. `biquadNodeQ` converts it.
- **Balance** is a `ChannelSplitterNode`, a gain per channel and a
  `ChannelMergerNode`. In the centre both gains are 1. Off centre, the far
  channel is turned down on a sine curve, and the near one stays at 1.

## Bands

```ts
type BandType =
  | 'peak'
  | 'low-shelf'
  | 'high-shelf'
  | 'low-pass'
  | 'high-pass'
  | 'band-pass'
  | 'notch'
  | 'all-pass';

interface Band {
  type: BandType;
  frequency: number; // Hz
  q: number;
  gain: number; // dB; only peaks and shelves use it
  enabled: boolean;
}
```

- **The types and what Q means follow Equalizer APO.** The filters are those
  of the Audio EQ Cookbook (Robert Bristow-Johnson), which APO and Web Audio
  also follow.
- **Shelves** take the shelf's midpoint as their frequency, with a Q. This is
  APO's `LSC`/`HSC` with Q, which AutoEQ writes, so AutoEQ presets load as
  they are.
- **Gain** is used by peaks and shelves only. Other types keep it, so
  switching a band back to a peak brings its gain back.
- **Limits:**

  | Value     | Range                                     |
  | --------- | ----------------------------------------- |
  | Frequency | 10 Hz to 24 kHz, and always below Nyquist |
  | Q         | 0.1 to 30 (APO's notch is 30)             |
  | Gain      | −30 to +30 dB                             |
  | Preamp    | −30 to 0 dB                               |
  | Bands     | 1 to 31 a preset                          |

- **A new band** is a flat peak with Q 1, in the middle of the widest gap
  between the bands, on a log scale, from 20 Hz to 20 kHz.

## Presets

```ts
interface EqPreset {
  id: string;
  name: string;
  autoPreamp: boolean;
  preamp: number; // dB, when not automatic
  bands: Band[];
  source?: string; // where it was imported from, such as AutoEQ
  owner?: string; // the plugin that made it
}
```

- The setting `eq` is `{ enabled, activePresetId, presets }`. The setting
  `balance` is a number from −1 (left) to 1 (right).
- **Flat** is always there, and cannot be deleted.
- Changing a band changes the active preset. There is no separate save.
  Writing to IndexedDB waits until the changes have stopped for about 300 ms,
  so that dragging a slider does not write every step.
- **The automatic preamp** is minus the highest point of the curve, rounded
  down to a tenth of a dB, and never above 0. An imported preset keeps the
  preamp it came with, with automatic off.
- The player listens to the settings service's `change` event, as it does
  for ReplayGain, and passes the values on to `AudioGraph`.

## Import and export

The format is Equalizer APO's configuration text. The app reads:

- `Preamp: -6.2 dB`
- `Filter N: ON|OFF TYPE Fc … Hz Gain … dB Q …`, with `BW oct` and slopes
  where APO allows them.

Keywords and units may be in any case, and a decimal comma is read as a
point. Lines it does not use, such as `Device:`, `Channel:`, `Include:` and
`GraphicEQ:`, are skipped, as are filters it cannot read, such as `IIR`.
After an import, the page lists what was skipped or brought within the
limits.

What each filter means follows APO's own code (`BiQuadFilterFactory`,
`BiQuadFilter` and `BiQuad`, as in the
[equalizerAPO64](https://github.com/TheFireKahuna/equalizerAPO64) mirror):

- A slope in dB per octave is the cookbook's shelf slope S = slope / 12.
- A shelf with neither Q nor slope has S = 0.9, at its midpoint.
- `LSC`/`HSC` are at their midpoint. `LS`/`HS` with a Q or a slope (`LS 6dB`,
  `LS 12dB`) are at their corner, which APO moves to the midpoint by
  10^(|gain| / (80 · S)): up for a low shelf, down for a high shelf.
- `BW Oct` is the cookbook's digital bandwidth; the app turns it into Q at
  48 kHz.
- Without Q, low-pass, high-pass and band-pass have Q 0.7071 and a notch
  Q 30. A peak or all-pass without Q or bandwidth is left out, as APO does.

How APO's filters become bands:

| APO                                        | Band                                                   |
| ------------------------------------------ | ------------------------------------------------------ |
| `PK`, `PEQ`, `Modal`                       | A peak, with its Q or bandwidth.                       |
| `LP`, `LPQ`, `HP`, `HPQ`, `BP`, `NO`, `AP` | The same type, with its Q, bandwidth or APO's default. |
| `LSC`, `HSC` with Q                        | A shelf, as it is.                                     |
| `LSC x dB`, `HSC x dB`                     | A shelf, with the Q of S = x / 12 at its gain.         |
| `LS`, `HS` without Q or slope              | A shelf with S = 0.9, at its midpoint.                 |
| `LS`, `HS` with Q, `LS 6dB`, `LS 12dB`, …  | A shelf at the midpoint of its corner.                 |
| `OFF` filters                              | Bands that are off.                                    |

All of these give the curve APO gives. The `BWLP`/`LRLP` families of an
earlier draft were PEACE's own, and are not part of APO's text.

Export writes the active preset in the same format, which Equalizer APO,
PEACE and AutoEQ users can read.

Files come in through the preset menu (Import from file…), by dropping them
on the Equalizer page, or from the clipboard (Paste from clipboard).

## Plugins

Plugins get `host.equalizer`. Reading it needs `equalizer:read` in the
manifest's `permissions`, changing it `equalizer:write`; without them its
methods throw.

```ts
interface PluginEqualizer {
  readonly enabled: boolean;
  setEnabled(on: boolean): Promise<void>;
  /** All presets, as copies. */
  presets(): PluginEqPreset[];
  active(): PluginEqPreset;
  activate(id: string): Promise<void>;
  /** Adds or replaces one of this plugin's own presets. */
  savePreset(
    preset: Omit<PluginEqPreset, 'id' | 'owner'> & { id?: string },
  ): Promise<string>;
  /** Deletes one of this plugin's own presets. */
  deletePreset(id: string): Promise<void>;
  /** The app's own APO parser, for a plugin that fetches presets. */
  parse(text: string, filename?: string): PluginParsedEq;
  on: On<{ change: { enabled: boolean; active: PluginEqPreset } }>;
}
```

- `PluginEqPreset.bands` uses the same `Band` type as the editor.
- A plugin changes and deletes only its own presets. The page says which
  plugin made one. They stay when the plugin goes, as the user may still
  want the sound; the user can delete them like any other preset.
- Every band and preamp a plugin hands over is clamped to the limits, so a
  plugin cannot make the filters unstable or the sound painfully loud.
- There is no balance and no access to the audio nodes.
- **AutoEQ search** is a plugin built on this, still to make: it searches
  AutoEQ's index for a headphone, fetches its `ParametricEQ.txt`, and saves
  it as a preset with `parse` and `savePreset`. That keeps network calls to
  AutoEQ out of the app.
- The plugin [Loudness](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/loudness) uses it: a Now
  playing button that switches a bass and treble curve on and off.

## Preferences

Both are a group of their own, Sound, on the Playback page of Preferences
(`<equalizer-preferences>`).

### Balance

A row with a slider from left to right, marked L, C and R. It is an
`<input type="range">` with a `<datalist>` mark in the centre, so it works
with the keyboard and screen readers as it is. The slider snaps to the centre
when close to it. A Reset button shows when the balance is off centre.

### The Equalizer page

A row in the Playback group opens it as a preferences subpage. From top to
bottom:

1. **Header.** A switch to turn the equalizer on, with the preset and its
   preamp under it. A combo row to pick the preset, with where it came from,
   and a menu: Duplicate; Import from file…, Paste from clipboard,
   Export…; Delete (not for Flat). A Name entry row renames the preset.
   After an import, what it left out is listed below.
2. **Graph.** The curve of all bands as an SVG path, on a log frequency
   scale, with a 0 dB line. The band with the focus has its own curve,
   faint and dashed. The scale is ±12 dB, and grows in steps of 6 dB to fit.
   Colours come from the theme's CSS custom properties.
3. **Bands.** One card per band, side by side, scrolling sideways, as in
   Easy Effects. Each card has, from top to bottom:
   - the band's number, with a switch to turn it off
   - its type, as a `<select>`
   - its frequency, in Hz. Arrow keys step it on a log scale. Shift steps
     finer.
   - its gain, as an upright slider (an `<input type="range">` turned with
     `writing-mode`) with a number under it. It is dimmed for types that do
     not use gain.
   - its Q
   - a button to remove the band, hidden when it is the last one

   An Add band button follows the last card. Bands stay in order of
   frequency: a card moves when its frequency field loses focus, and focus
   moves with it.

   A Reset to flat button, after Add band, sets every gain to 0.

4. **Preamp.** An Automatic switch, with the value it gives, and a number
   when it is off.

In a page narrower than 30rem the cards become a list, one band a row, with
a sideways gain slider. A container query does this, without script.

Each card is a group with a name such as "Band 3, peak, 1 kHz". Removing a
band moves focus to the card next to it.

## Code

| Where                                              | What                                                                                       |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `src/utils/eq/model.ts`                            | Band, preset and settings types, limits, sanitizing, `sortBands`, `newBand`, `uniqueName`. |
| `src/utils/eq/coefficients.ts`                     | The cookbook filters, and how a band maps to a Web Audio node.                             |
| `src/utils/eq/response.ts`                         | The curve, for the graph and the automatic preamp.                                         |
| `src/utils/eq/balance.ts`                          | The gain of each channel for a balance.                                                    |
| `src/utils/eq/apo.ts`                              | Reading and writing APO text, with the import summary.                                     |
| `src/components/player/audio-graph.ts`             | The equalizer and balance nodes.                                                           |
| `src/utils/settings.ts`                            | The `eq` and `balance` settings.                                                           |
| `src/components/settings/equalizer-preferences.ts` | The Sound group and the Equalizer page, built like `collection-preferences.ts`.            |
| `src/components/settings/eq-graph.ts`              | The graph.                                                                                 |
| `src/components/settings/eq-preset-menu.ts`        | The preset menu.                                                                           |
| `src/styles/equalizer.ts`                          | Their styles.                                                                              |
| `src/plugins/equalizer.ts`                         | `host.equalizer`, typed in `src/plugins/api.ts`.                                           |

Everything in `src/utils/eq/` is plain functions, without Web Audio, so it
is tested directly.

## Tests

- **Filters:** every type's response at known points: a peak's gain at its
  frequency, −3 dB at a Butterworth filter's cutoff, half a shelf's gain at
  its midpoint, 0 dB through an all-pass.
- **APO:** text as AutoEQ writes it and the examples of APO's reference, every filter type in the table above, skipped
  lines, decimal commas, a byte order mark, and export then import giving the
  same preset.
- **`AudioGraph`:** with a stand-in `AudioContext`: which nodes connect, the
  bypass, the rebuild at a new sample rate, and the preamp in the gain.
- **The page:** the balance (gliding, snapping, storing once let go), adding
  a band to Flat, importing, keeping bands in order, the arrow keys, removing,
  storing once changes stop, and following a plugin's change.
- **Plugins:** the permissions, only touching its own presets, clamping,
  and change events until the plugin stops. Loudness has its own tests in
  jsmusicdb-plugins.

## Phases

| Phase | Work                                                                                                             | Status |
| ----- | ---------------------------------------------------------------------------------------------------------------- | ------ |
| 1     | Band model, filters, curve, automatic preamp, balance gains, with tests.                                         | Done   |
| 2     | Reading and writing APO text, with tests on AutoEQ's and APO's own examples.                                     | Done   |
| 3     | `AudioGraph`: equalizer and balance nodes, bypass, gliding, rebuild. Settings, and the player listening to them. | Done   |
| 4     | The balance row.                                                                                                 | Done   |
| 5     | The Equalizer page: the bands and the graph.                                                                     | Done   |
| 6     | The Equalizer page: presets, import and export.                                                                  | Done   |
| 7     | `host.equalizer` for plugins, with an example plugin (Loudness, in jsmusicdb-plugins).                           | Done   |
| 8     | README, screenshots, style guide.                                                                                |        |

## Risks

- **APO's code is read from a mirror.** The SourceForge source could not be
  fetched; the conversions follow the equalizerAPO64 mirror. Checking an
  import against APO's own curve, in APO or Room EQ Wizard, would settle it.
- **Clicks.** Replacing a shelf node while music plays clicks without the
  fade. The fade has to be short enough to go unnoticed while dragging.
- **CPU on phones.** Thirty-one bands at 96 kHz is real work. The bypass
  keeps the cost at zero when the equalizer is off, but a full preset has to
  be measured on a phone.
