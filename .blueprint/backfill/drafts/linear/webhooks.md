# linear/webhooks

## Purpose

Take Linear's signed, fresh webhooks and tell each team a board-visible change touched that it changed.

## Requirements

### Requirement: Only Linear's signature is taken

A delivery MUST be refused with 401 "Bad signature", telling no team, unless its `linear-signature` header is the hex HMAC-SHA256 of the exact body under the webhook signing secret (either letter case).

- **Scenario: Signed with another secret** <!-- accepted -->
  - **WHEN** a delivery is signed with a secret other than the app's
  - **THEN** it is answered 401 "Bad signature" and no team is told
- **Scenario: Missing or malformed signature** <!-- accepted -->
  - **WHEN** a delivery has an empty signature, or one that isn't hex such as "zz"
  - **THEN** it is answered 401 and no team is told
- **Scenario: Upper-case signature** <!-- accepted -->
  - **WHEN** a delivery's signature is the correct HMAC written in upper-case hex
  - **THEN** the signature is accepted
- **Scenario: No signing secret set** <!-- accepted -->
  - **GIVEN** the app has no webhook signing secret
  - **WHEN** any delivery arrives, however it is signed
  - **THEN** it is answered 401 and no team is told

### Requirement: Oversized bodies refused unread

A delivery whose body is larger than 1 MiB MUST be refused with 413 "Too large for a webhook" before its signature is checked.

- **Scenario: Body over a mebibyte** <!-- accepted -->
  - **WHEN** a correctly signed delivery's body is over 1 MiB
  - **THEN** it is answered 413 "Too large for a webhook" and no team is told

### Requirement: Body must be a JSON object

A signed delivery whose body is not JSON MUST be refused with 400 "Expected JSON", and one that is JSON but not an object with 400 "Expected a JSON object", telling no team.

- **Scenario: Not JSON** <!-- accepted -->
  - **WHEN** a signed delivery's body is "not json"
  - **THEN** it is answered 400 "Expected JSON" and no team is told
- **Scenario: JSON but not an object** <!-- accepted -->
  - **WHEN** a signed delivery's body is `null`, `[]` or `42`
  - **THEN** it is answered 400 "Expected a JSON object" and no team is told

### Requirement: Fresh deliveries only

A signed delivery MUST be refused with 400 "Stale delivery", telling no team, unless its `webhookTimestamp` is a number of milliseconds within 60 seconds of now, before or after.

- **Scenario: Older than a minute** <!-- accepted -->
  - **WHEN** a signed delivery's timestamp is 61 seconds old
  - **THEN** it is answered 400 "Stale delivery" and no team is told
- **Scenario: No timestamp** <!-- accepted -->
  - **WHEN** a signed delivery has no numeric `webhookTimestamp`
  - **THEN** it is answered 400 "Stale delivery"

### Requirement: Only board-visible changes tell a team

An accepted delivery SHALL tell its team only when it is about an issue or a cycle and, for an issue update that lists its changed fields, at least one of them is title, number, due date, priority, estimate, assignee, state, team, cycle, archived or trashed; every other accepted delivery is answered 204 without telling anyone.

- **Scenario: Issue due date changed** <!-- accepted -->
  - **WHEN** a fresh signed delivery says team A's issue had its due date changed
  - **THEN** it is answered 204 and team A's boards hear it changed, once
- **Scenario: Cycle changed** <!-- accepted -->
  - **WHEN** a fresh signed delivery says team A's cycle was updated
  - **THEN** team A is told
- **Scenario: Comment created** <!-- accepted -->
  - **WHEN** a fresh signed delivery says a comment was created on team A
  - **THEN** it is answered 204 and no team is told
- **Scenario: Only the description changed** <!-- accepted -->
  - **WHEN** an issue update's changed fields are only its description and updated-at time
  - **THEN** it is answered 204 and no team is told
- **Scenario: Update that doesn't say what changed** <!-- accepted -->
  - **WHEN** an issue update carries no list of changed fields
  - **THEN** its team is told, since any field may have changed

### Requirement: Every team the change touched

An accepted board-visible change SHALL tell the issue's or cycle's current team and, when the issue moved, the team it moved from, each once; a change naming no team tells nobody.

- **Scenario: Issue moved between teams** <!-- accepted -->
  - **WHEN** an issue update says the issue is now in team B and was in team A
  - **THEN** both team A and team B are told, each once

### Requirement: Delivery taken even when a team can't be told

A board-visible delivery SHALL be answered 204 even when a team's boards can't be told, logging an error that names the team, rather than failing so Linear retries.

- **Scenario: Team's channel is down** <!-- accepted -->
  - **GIVEN** team A's channel fails when told
  - **WHEN** a fresh signed delivery changes team A's issue
  - **THEN** it is answered 204 and an error naming team A is logged
