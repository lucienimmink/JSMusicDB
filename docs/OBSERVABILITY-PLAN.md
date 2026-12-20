# Plan: end-to-end observability

Status: done, in JSMusicDB 4.14.0 and node-mp3stream 6.3.0.

## Goal

When something goes wrong in the app ("the music stopped", "the page stayed
empty"), the owner of the server can find out what happened, on both sides, in
Grafana, without opening the browser's developer tools on the device that had the
problem.

## Decisions

1. **Everything goes to a Grafana LGTM service** (`grafana/otel-lgtm`), at an
   address in the server's configuration:
   `OTEL_EXPORTER_OTLP_ENDPOINT=http://<ip>:4318`.
2. **That address is the only switch.** With it, the server and the app both
   report; without it, neither does. There is no separate setting in the app.
3. **The app sends its reports through node-mp3stream**, not straight to Grafana.
   The app is served over https, and a browser blocks calls from there to
   `http://<ip>:4318`. It also means that only the server has to reach Grafana,
   and that only accounts that are logged in can send anything.
4. **Problems only, no usage statistics.** No page views, clicks or listening
   history from the app.

## How it works

1. The app asks the server whether telemetry is on.
2. If so, it gives each API call a trace id in a `traceparent` header. The
   server's work for that call, and its log lines, join the same trace.
3. Audio can't carry headers. The server puts audio requests in the trace of the
   `POST /api/media` that made their address.
4. The app sends its own problems, with their trace ids, to the server, which
   passes them on to Grafana.

The app may only send `traceparent` after step 1. Servers released before this
don't allow the header, so every call to them would fail the CORS check.

In Grafana there are two services: `jsmusicdb` (the app) and `node-mp3stream`.

## The parts

### Part 1: the server

- `src/modules/telemetry.ts`: sends traces and logs when the address is set, and
  does nothing otherwise. An address without `http://` works too. If Grafana can't
  be reached, the server carries on and logs that at most once every 10 minutes.
- `src/middleware/telemetry.ts`: a span per request with the route **pattern**,
  status and account. The pattern, because the real path of audio contains its
  token. Static files only when they fail.
- Audio: the span lasts as long as the file is being sent, and says how that
  ended: `complete`, `closed-by-client` or `read-error`.
- Failures that were silent are now logged: 500s on `/api/media`, files that can't
  be read halfway, expired audio addresses, and unexpected errors during sign-in.
- Log files are limited to 5 files of 5 MB each.

### Part 2: the API

- `node-mp3stream-openapi-spec`, a minor version:
  - `GET /api/telemetry` (`getTelemetryStatus`): `{ "enabled": true }`.
  - `POST /api/telemetry` (`createTelemetryReport`): a list of requests and problems
    with fixed fields and a maximum length for each; answers 204, 400, 401, 404
    (telemetry is off), 413 or 429.
- `node-mp3stream`: both endpoints. Login needed, 64 KB body limit, 10 reports a
  minute per account. The account comes from the login, not from the report. The
  server corrects the times for a device with a wrong clock.

### Part 3: the app

- `src/services/telemetry.ts`: buffer, filter and sending. Sends every 30 s when
  there is something to send, and when the page is hidden, with
  `fetch(..., { keepalive: true })`. `sendBeacon` can't send the login header.
- Middleware in `src/api/node-mp3stream/client.ts`: `traceparent` on API calls, and
  how long each took as the app saw it. Not for artwork lookups: there are too many,
  and most artwork is simply not there.
- After a request without an answer, the app asks again whether telemetry is on
  before it adds the header to the next.
- Listeners for uncaught errors, installed before anything else starts.
- Calls from `stream-recovery.ts`, `player.ts`, the event source, the plugin host
  and `pwa-update.ts`.
- Fix `normalizeApiError`: it looks for `code` in the wrong place, so
  `NodeMp3StreamApiError.code` stays empty for the server's normal
  `{ error: { code } }` answer.
- About: a line that says whether problems are reported to the server, so that
  people using someone else's server can see it.
- A server without the endpoint answers 404, which counts as off.

| Kind       | When                                                                                 |
| ---------- | ------------------------------------------------------------------------------------ |
| `error`    | Uncaught error or rejected promise                                                   |
| `api`      | Call to the server that failed or took over 5 s: route, status, code, duration       |
| `playback` | Stall, recovery (worked or not), final failure: media error code, position, media id |
| `events`   | Event stream lost, and how long it took to come back                                 |
| `plugin`   | Plugin that failed to load or threw: plugin id and version                           |
| `worker`   | Service worker that failed to install or update                                      |

Each report also has the app version, the browser, and a random session id that is
new on every page load.

**Never reported:** tokens, passwords, media URLs, query strings, and the contents
of requests and responses. The filter runs in the app and again on the server.
Error messages can still contain a track or file name.

**Limits:** 100 entries in the buffer; the same problem in a row is counted, not
repeated. A failed report is never itself reported. What isn't sent yet is kept in
IndexedDB, so a crash or lost connection doesn't lose it.

### Later, if needed

- A Grafana dashboard in the server's repository.
- Readable stack traces. The app is minified; the source maps are on the website,
  but only for the current version.

## Order of release

Spec, then server, then app. Old and new versions work together in every
combination, so `MINIMALSTREAMVERSION` stays as it is.

## Tests

- Server (part 1): the real server process against a collector in the test;
  the trace covers the call, its audio and its log lines; no media token or JWT is
  sent. Also tried by hand against `grafana/otel-lgtm`.
- Server (part 2): limits give 413 and 429; off gives 404; a report can't claim
  another account.
- App: the filter, with real examples of tokens and URLs; repeats are counted; off
  means no request and no `traceparent`; a failing report doesn't cause another.
- Together, by hand, in Chromium with `grafana/otel-lgtm`: a track's file is removed
  just before it plays, and both sides are in one trace in Grafana. And against a
  server without telemetry: nothing is sent.

## Risks

| Risk                                | Answer                                                          |
| ----------------------------------- | --------------------------------------------------------------- |
| Private data in a report            | Fixed fields, filter on both sides, nothing from request bodies |
| A broken app floods the server      | Buffer, counting of repeats, limit per account                  |
| Grafana LGTM has no login on 4318   | Keep it on the local network; only the server has to reach it   |
| Problems before login can't be sent | Kept on the device, sent after the next login                   |
