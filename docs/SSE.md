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

| SSE event name            | Data schema                      | Description                                |
| ------------------------- | -------------------------------- | ------------------------------------------ |
| `library.scan-progress`   | `LibraryScanEventData`           | Library scan status and optional progress. |
| `playback.target-added`   | `PlaybackTargetEventData`        | A playback target was discovered or added. |
| `playback.target-updated` | `PlaybackTargetEventData`        | A playback target changed.                 |
| `playback.target-removed` | `PlaybackTargetRemovedEventData` | A playback target was removed.             |
| `playback.state`          | `PlaybackStateEventData`         | Playback transport state changed.          |
| `playback.position`       | `PlaybackPositionEventData`      | Playback position changed.                 |
| `playback.volume`         | `PlaybackVolumeEventData`        | Volume and/or mute state changed.          |
| `playback.ended`          | `PlaybackEndedEventData`         | A media resource finished playing.         |
| `playback.error`          | `PlaybackErrorEventData`         | A playback operation failed.               |

### `library.scan-progress`

`LibraryScanEventData`:

| Property   | Type                         | Required | Constraints                                   |
| ---------- | ---------------------------- | -------- | --------------------------------------------- |
| `progress` | `number \| string`           | No       | Numeric progress is an integer from 0 to 100. |
| `status`   | `ready \| scanning \| error` | Yes      |                                               |

### `playback.target-added`, `playback.target-updated`

`PlaybackTargetEventData` contains a required `target`:

| Property              | Type                   | Required |
| --------------------- | ---------------------- | -------- |
| `target.id`           | `string`               | Yes      |
| `target.type`         | `dlna`                 | Yes      |
| `target.name`         | `string`               | Yes      |
| `target.manufacturer` | `string`               | No       |
| `target.model`        | `string`               | No       |
| `target.available`    | `boolean`              | Yes      |
| `target.capabilities` | `PlaybackCapabilities` | Yes      |

`PlaybackCapabilities` requires boolean properties `play`, `pause`, `stop`,
`seek`, `volume`, and `mute`.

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
`COMMAND_TIMEOUT`, `AUTHENTICATION_REQUIRED`, and `INTERNAL_ERROR`.
