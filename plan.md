# Event and EventBus Simplification Plan

## Goal

Reduce the complexity of application-wide event handling while preserving
existing behavior. Replace the global `EventBus` incrementally with explicit,
typed communication patterns that fit the existing Lit application.

## Constraints

- Do not add general-purpose JavaScript event or state-management libraries
  when browser-native APIs can meet the need.
- `@lit/context` is allowed because Lit is the application's UI foundation.
- RxJS is explicitly out of scope.
- Prefer a staged migration over a big-bang rewrite.
- Keep existing playback, navigation, settings, and UI behavior intact.

## Target Architecture

- Use `@lit/context` to provide shared services, such as player and settings
  services, to Lit components.
- Let services own their state and expose typed methods for commands.
- Use native `EventTarget` and typed `CustomEvent` notifications where
  consumers need to react to shared service state changes. Context provides
  access to a service; it does not by itself make mutations to that service
  reactive.
- Use DOM `CustomEvent`s for local component communication when the DOM
  hierarchy is appropriate. Set `bubbles` and `composed` when events must cross
  shadow DOM boundaries.
- Use direct service method calls for commands, rather than broadcasting
  command-like events.
- Use `AbortController`-backed listener registration to make listener cleanup
  reliable when components disconnect.
- Do not introduce RxJS or another general-purpose event/store dependency.

## Migration Phases

### 1. Inventory Existing Events

Inspect every `EventBus.emit`, `EventBus.on`, and `EventBus.off` call. Create an
event catalog containing:

- Event name and payload shape.
- Producers and consumers.
- Whether it represents a command, state update, application notification, or
  local UI interaction.
- Event frequency and lifecycle requirements.
- Current behavior that must be preserved.

Pay particular attention to high-frequency notifications such as player
updates, duplicate or overlapping events, and listeners whose registration
and cleanup are not symmetrical.

### 2. Define Typed Contracts and Service Boundaries

Define typed interfaces for the player, settings, and any other shared
services. Choose the root Lit component that provides each service through
`@lit/context`, and identify which components consume it.

For each shared state service, specify how state changes reach consumers.
Prefer semantic, typed change notifications over a broad event that requires
every listener to inspect loosely typed payloads. Keep event payloads as
explicit objects rather than positional arguments.

### 3. Migrate a Small Pilot

Select one low-risk event flow and migrate it end to end. Validate the
`@lit/context` provider/consumer pattern, typed service APIs, native event
notifications, and listener cleanup before applying the pattern more broadly.

### 4. Migrate Local UI Events and Commands

Replace local component-to-component notifications with DOM `CustomEvent`s
where bubbling through the component hierarchy is appropriate.

Replace command events with methods on the relevant injected service. Migrate
related producers and consumers together so a command is not handled by both
the old bus and the new service.

### 5. Migrate Shared State and Application Notifications

Move player and settings state behind their typed services and provide those
services through `@lit/context`. Use native `EventTarget`/`CustomEvent`
notifications only where consumers need to observe changes without a direct
command call.

Preserve the current player UI update cadence. Measure or inspect high-frequency
flows before changing their timing or batching behavior; any such behavior
change must be intentional and covered by tests.

Migrate remaining application-wide notifications in cohesive groups. Remove
each old producer/listener pair as its replacement is completed.

### 6. Remove the Legacy EventBus

After all event flows have migrated:

- Remove remaining `EventBus` imports and calls.
- Delete the obsolete event constants and `EventBus.ts`.
- Remove any temporary migration adapters.
- Confirm that no flow is still using both old and new notification paths.

## Validation

Add focused tests for:

- Typed service commands and state notifications.
- Lit consumers updating when provided service state changes.
- DOM events crossing shadow DOM boundaries where required.
- Listener cleanup when a component disconnects or its abort signal is
  cancelled.
- Playback controls, track updates, settings changes, and navigation behavior.

Run the TypeScript typecheck, lint, test suite, and production build throughout
the migration and again after removing the legacy bus.

## Completion Criteria

- No application code imports or calls the global `EventBus`.
- `EventBus.ts` and obsolete event constants are removed.
- Shared services and event payloads have explicit TypeScript types.
- No new general-purpose event/state dependency has been added; `@lit/context`
  is the only permitted integration dependency for this work.
- Existing user-visible behavior is preserved and the validation checks pass.
