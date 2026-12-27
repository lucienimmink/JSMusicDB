# node-mp3stream Server-Sent Events

This document records the SSE event names and payload data defined by the
checked-in OpenAPI contract in [`api-spec/openapi.yaml`](../api-spec/openapi.yaml).
The generated schema types are available from
[`src/api/node-mp3stream/generated/schema.d.ts`](../src/api/node-mp3stream/generated/schema.d.ts).

## Connection and framing

Connect to `GET /stream` using Fetch and send the access token as a Bearer
token:

```http
Accept: text/event-stream
Authorization: Bearer <jwt>
```

Do not put access or refresh tokens in the URL. Each SSE frame can contain
`id`, `event`, and one or more `data` lines. The joined `data` value is JSON.
The SSE `id` is process-local and monotonically increasing; persistent replay
is not guaranteed. On reconnect, fetch current playback state from the REST API
when necessary.

## Typed event map

`data` below refers to the decoded JSON event envelope. The event-specific
payload is nested in its `data` property.

```ts
import type { components } from './src/api/node-mp3stream/generated/schema';

type NodeMp3StreamEventDataMap = {
  'library.scan-progress': components['schemas']['LibraryScanEventData'];
  'playback.target-added': components['schemas']['PlaybackTargetEventData'];
  'playback.target-updated': components['schemas']['PlaybackTargetEventData'];
  'playback.target-removed': components['schemas']['PlaybackTargetRemovedEventData'];
  'playback.state': components['schemas']['PlaybackStateEventData'];
  'playback.position': components['schemas']['PlaybackPositionEventData'];
  'playback.volume': components['schemas']['PlaybackVolumeEventData'];
  'playback.ended': components['schemas']['PlaybackEndedEventData'];
  'playback.error': components['schemas']['PlaybackErrorEventData'];
  'playback.now-playing': components['schemas']['PlaybackNowPlaying'];
  'playback.command': components['schemas']['PlaybackCommandEventData'];
  'playback.remote': components['schemas']['PlaybackRemoteEventData'];
};

type NodeMp3StreamEventName = keyof NodeMp3StreamEventDataMap;

type NodeMp3StreamEventEnvelope<Name extends NodeMp3StreamEventName> = {
  eventId: string;
  timestamp: string;
  targetId?: string;
  data: NodeMp3StreamEventDataMap[Name];
};
```

`eventId` is the event identifier inside the JSON envelope. `timestamp` is an
ISO date-time string. Playback events may include `targetId`; the library scan
event does not require it.

## Events

| SSE event name            | Data schema                      | Description                                 |
| ------------------------- | -------------------------------- | ------------------------------------------- |
| `library.scan-progress`   | `LibraryScanEventData`           | Library scan status and optional progress.  |
| `playback.target-added`   | `PlaybackTargetEventData`        | A playback target was discovered or added.  |
| `playback.target-updated` | `PlaybackTargetEventData`        | A playback target changed.                  |
| `playback.target-removed` | `PlaybackTargetRemovedEventData` | A playback target was removed.              |
| `playback.state`          | `PlaybackStateEventData`         | Playback transport state changed.           |
| `playback.position`       | `PlaybackPositionEventData`      | Playback position changed.                  |
| `playback.volume`         | `PlaybackVolumeEventData`        | Volume and/or mute state changed.           |
| `playback.ended`          | `PlaybackEndedEventData`         | A media resource finished playing.          |
| `playback.error`          | `PlaybackErrorEventData`         | A playback operation failed.                |
| `playback.now-playing`    | `PlaybackNowPlaying`             | What a JSMusicDB app plays of its own.      |
| `playback.command`        | `PlaybackCommandEventData`       | Another device plays on this one.           |
| `playback.remote`         | `PlaybackRemoteEventData`        | A device that follows this one controls it. |

### `library.scan-progress`

`LibraryScanEventData`:

| Property   | Type                         | Required | Constraints                                   |
| ---------- | ---------------------------- | -------- | --------------------------------------------- |
| `progress` | `number \| string`           | No       | Numeric progress is an integer from 0 to 100. |
| `status`   | `ready \| scanning \| error` | Yes      |                                               |

### `playback.target-added`, `playback.target-updated`

`PlaybackTargetEventData` contains a required `target`:

| Property              | Type                          | Required |
| --------------------- | ----------------------------- | -------- |
| `target.id`           | `string`                      | Yes      |
| `target.type`         | `dlna`, `cast` or `jsmusicdb` | Yes      |
| `target.name`         | `string`                      | Yes      |
| `target.manufacturer` | `string`                      | No       |
| `target.model`        | `string`                      | No       |
| `target.available`    | `boolean`                     | Yes      |
| `target.capabilities` | `PlaybackCapabilities`        | Yes      |

`PlaybackCapabilities` requires boolean properties `play`, `pause`, `stop`,
`seek`, `volume`, and `mute`.

The event has no `nowPlaying`, which the list of targets does have: keep the one
you know.

### `playback.target-removed`

`PlaybackTargetRemovedEventData`:

| Property   | Type     | Required |
| ---------- | -------- | -------- |
| `targetId` | `string` | Yes      |

### `playback.state`

`PlaybackStateEventData`:

| Property     | Type                     | Required | Constraints       |
| ------------ | ------------------------ | -------- | ----------------- |
| `transport`  | `PlaybackTransportState` | Yes      | See values below. |
| `mediaId`    | `string`                 | No       |                   |
| `positionMs` | `integer`                | No       | Minimum 0.        |
| `durationMs` | `integer`                | No       | Minimum 0.        |

`PlaybackTransportState` is one of `idle`, `loading`, `playing`, `paused`,
`stopped`, `transitioning`, `error`, or `unknown`.

### `playback.position`

`PlaybackPositionEventData`:

| Property     | Type      | Required | Constraints |
| ------------ | --------- | -------- | ----------- |
| `mediaId`    | `string`  | No       |             |
| `positionMs` | `integer` | Yes      | Minimum 0.  |
| `durationMs` | `integer` | No       | Minimum 0.  |

### `playback.volume`

`PlaybackVolumeEventData` accepts either or both properties:

| Property | Type      | Required                                | Constraints       |
| -------- | --------- | --------------------------------------- | ----------------- |
| `volume` | `number`  | One of `volume` or `muted` is required. | 0 to 1 inclusive. |
| `muted`  | `boolean` | One of `volume` or `muted` is required. |                   |

### `playback.ended`

`PlaybackEndedEventData`:

| Property  | Type     | Required |
| --------- | -------- | -------- |
| `mediaId` | `string` | Yes      |

### `playback.now-playing`

Since 8.7.0, to every stream of the account. `targetId` in the envelope says
which app it is. `PlaybackNowPlaying`:

| Property     | Type                     | Required | Constraints                                        |
| ------------ | ------------------------ | -------- | -------------------------------------------------- |
| `transport`  | `PlaybackTransportState` | Yes      | `idle` for nothing; the rest is left out then.     |
| `trackId`    | `string`                 | No       | Left out for a dropped file, which has a `title`.  |
| `title`      | `string`                 | No       | For a dropped file.                                |
| `artist`     | `string`                 | No       | For a dropped file, when it is known.              |
| `positionMs` | `integer`                | No       | At the time of the event: count on while it plays. |
| `durationMs` | `integer`                | No       |                                                    |
| `shuffled`   | `boolean`                | No       |                                                    |
| `revision`   | `string`                 | No       | Another one whenever the queue changes.            |
| `index`      | `integer`                | No       | Where the track is in the queue.                   |

The event never has the `queue` itself. Read it from
`GET /api/playback/targets/{targetId}/now-playing` when `revision` is one you
don't have. After a reconnect the list of targets has `nowPlaying` for each app.

### `playback.command`, `playback.remote`

Only on the stream opened with `?clientId=`, for the app with that id. Both have
a `requestId`, which the app answers with
`POST /api/playback/clients/{clientId}/reports`, and `from`, the name of the
device that asked.

- `playback.command`: another device plays its music on this one. `type` is
  `load`, `play`, `pause`, `stop`, `seek` or `next` (the tracks after this one
  changed).
- `playback.remote`: a device that follows this one presses a button. `command`
  has the `type`: `play`, `pause`, `next`, `previous`, `seek`, `shuffle`, `jump`,
  `start` or `append` (spec 8.8.0: only to a device that registered with it).

### `playback.error`

`PlaybackErrorEventData` has a required `error` object:

| Property         | Type     | Required |
| ---------------- | -------- | -------- |
| `error.code`     | `string` | Yes      |
| `error.message`  | `string` | Yes      |
| `error.targetId` | `string` | No       |
| `error.details`  | `object` | No       |

The documented playback error codes are `TARGET_NOT_FOUND`,
`TARGET_UNAVAILABLE`, `UNSUPPORTED_OPERATION`, `UNSUPPORTED_MEDIA`,
`MEDIA_NOT_FOUND`, `MEDIA_NOT_REACHABLE`, `INVALID_POSITION`, `UPNP_ERROR`,
`CAST_ERROR`, `COMMAND_TIMEOUT`, `AUTHENTICATION_REQUIRED`, `AUTOPLAY_BLOCKED`,
`TAKEN_OVER`, `QUEUE_CHANGED`, and `INTERNAL_ERROR`.
