# api/schema

## Purpose

The GraphQL contract the board relies on: its queries, the team update subscription, and mutations that answer with success or a typed failure.

## Requirements

### Requirement: Signed-out reads

Without a session, `viewer` SHALL be null with no error, while any field that reads Linear (such as `teams` or `team`) MUST come back null with an `UNAUTHENTICATED` error; a session whose Linear token was revoked MUST read as signed out for `viewer`.

- **Scenario: No session**
  - **GIVEN** nobody is signed in
  - **WHEN** `{ viewer { name } teams { name } }` is asked
  - **THEN** the data is `viewer: null, teams: null` with one error whose code is `UNAUTHENTICATED`
- **Scenario: Revoked token reads as signed out**
  - **GIVEN** a session whose Linear token Linear now rejects
  - **WHEN** `viewer` is asked
  - **THEN** it is null, without an error

### Requirement: Today in UTC

`today` SHALL be the calendar date, `YYYY-MM-DD`, that issues are placed against, counted in UTC, so near midnight it can differ from the day where the PM is.

- **Scenario: Evening in the Americas**
  - **GIVEN** it is 21:00 on Oct 19 in New York (01:00 Oct 20 UTC)
  - **WHEN** `today` is asked
  - **THEN** it is `2026-10-20`

### Requirement: The team asked for, else a default

`team(id)` SHALL be the team with that id when the viewer can see it; without an id, or with one the viewer can't see, it MUST be the first team the viewer is a member of, else the first team by name, and null only when the viewer can see no teams. <!-- verify: should an id the viewer can't see fall back to the default team silently, rather than answering null or an error? -->

- **Scenario: Unknown id falls back to the default**
  - **GIVEN** the viewer is a member of S.H.I.E.L.D. Ops only, and can also see Avengers
  - **WHEN** `team` is asked with Avengers' id, then with no id, then with an id of no team they can see
  - **THEN** it is Avengers, then S.H.I.E.L.D. Ops, then S.H.I.E.L.D. Ops
- **Scenario: On no team**
  - **GIVEN** the viewer can see Ops and Avengers but is a member of neither
  - **WHEN** `team` is asked with no id
  - **THEN** it is Avengers, the first by name, and with no teams to see it is null

### Requirement: Viewer survives a failing team list

`teams` SHALL be nullable, so when Linear fails on the team list the answer MUST still carry `viewer`, with `teams` null and the failure in `errors`.

- **Scenario: Linear fails on teams only**
  - **GIVEN** Linear answers who the viewer is but fails listing teams
  - **WHEN** `{ viewer { name } teams { name } }` is asked
  - **THEN** `viewer` has their name, `teams` is null and one error says why

### Requirement: Subscribing to a team's updates

`teamWeatherUpdated(teamId)` SHALL be refused with a top-level error, coded `UNAUTHENTICATED` when signed out, `TEAM_NOT_FOUND` when the team doesn't exist or the viewer can't see it, and `UNAVAILABLE` where live updates aren't offered.

- **Scenario: Team the viewer can't see**
  - **WHEN** someone signed in subscribes with `teamId: "not-a-team"`
  - **THEN** no stream starts and the error's code is `TEAM_NOT_FOUND`

### Requirement: Each update reads the board afresh

Each `teamWeatherUpdated` answer SHALL carry `today` and `team` as they read at that moment, with Linear, the stored rules, placements, capacity and time off read again and today moved on if a UTC day began; an update MUST come when an issue changes in Linear, when the board is changed here, and when a new UTC day begins, with changes close together (about a second) answered once, and the first update a moment after subscribing for whatever changed since the board was read.

- **Scenario: Saved elsewhere since the board loaded**
  - **GIVEN** a board subscribed to Avengers, and another PM then sets its Drop alert to 15
  - **WHEN** the next update comes
  - **THEN** its `team.rules.dropAlertPercent` is 15, with the team's people on it
- **Scenario: A new day between updates**
  - **GIVEN** the first update read `today` as `2026-10-19`
  - **WHEN** an update comes after UTC midnight
  - **THEN** its `today` is `2026-10-20` and the board is placed against that day
- **Scenario: A burst of changes**
  - **GIVEN** one edit in Linear sends three webhooks within half a second
  - **WHEN** they arrive
  - **THEN** the board gets one update for them

### Requirement: Last update once the team is out of sight

When an update finds the viewer can no longer see the team (signed out, token rejected, or no longer given the team), it SHALL answer with `team` null and MUST be the last: the stream ends after it.

- **Scenario: Signed out while watching**
  - **GIVEN** a board subscribed to Avengers whose session then ends
  - **WHEN** the team next changes
  - **THEN** that update has `team: null` with an `UNAUTHENTICATED` error, and the stream then ends

### Requirement: Mutations answer with a result union

Every mutation SHALL answer with a union of its success payload and the failures a client is expected to handle, each failure implementing `Error { message }` with a message fit to show the user, so `... on Error { message }` covers any the client doesn't single out; anything unexpected, such as the database failing, MUST come back as a top-level error instead.

- **Scenario: Expected failure in the data**
  - **WHEN** `updateQuadrantRules` is asked for a team the viewer can't see
  - **THEN** there are no `errors`, and the answer is `TeamNotFound` with `message` "There's no such team, or you can't see it." and that `teamId`
- **Scenario: Database failure stays top-level**
  - **GIVEN** the database is locked when rules are saved
  - **WHEN** `updateQuadrantRules` is asked
  - **THEN** `data` is null and the top-level error says "D1_ERROR: database is locked"

### Requirement: Unauthorized and rate limited on any mutation

Every mutation SHALL answer `Unauthorized` when signed out ("Sign in with Linear first."), when Linear rejects the session ("Linear rejected the session; sign in again.") or when Linear forbids the change ("Linear won't let you change that. Sign in again to allow changes, or ask an admin of the team for access."), and `LinearRateLimited` ("Linear's rate limit is spent for now; try again later.") with `resetAt` as an ISO 8601 time when Linear says when its budget is back, else null; nothing MUST be saved in any of these cases.

- **Scenario: Revoked session saves nothing**
  - **GIVEN** Linear rejects the session's token
  - **WHEN** `updateQuadrantRules` is asked for Avengers
  - **THEN** the answer is `Unauthorized` with "Linear rejected the session; sign in again." and Avengers keeps its rules
- **Scenario: Rate limit with a reset time**
  - **GIVEN** Linear's budget is spent until 12:30 UTC on Oct 18
  - **WHEN** any mutation is asked
  - **THEN** the answer is `LinearRateLimited` with `resetAt` "2026-10-18T12:30:00.000Z", and with a sign-in that can't write to Linear, `reassignIssue` is `Unauthorized` with the "Linear won't let you change that…" message instead

### Requirement: Which failures each mutation answers

Besides `Unauthorized` and `LinearRateLimited`, `updateQuadrantRules` SHALL answer `InvalidRules` (with `problems`, each a `field` and `message`) or `TeamNotFound`; `setCapacity` `InvalidCapacity`, `TeamNotFound` or `UserNotFound`; `addTimeOff` and `removeTimeOff` `InvalidTimeOff`, `TimeOffNotFound`, `TeamNotFound` or `UserNotFound`; `overrideQuadrant`, `clearOverride` and `reassignIssue` `IssueNotFound`. Input is checked before the team or person is looked up, and a user id given to `reassignIssue` that isn't a member of the issue's team MUST be a top-level `BAD_USER_INPUT` error rather than a failure in the union. <!-- verify: should handing an issue to a non-member be a typed UserNotFound in ReassignResult instead of a top-level BAD_USER_INPUT error? -->

- **Scenario: Bad rules for a team out of sight**
  - **GIVEN** rules with `urgencyWindowDays: 0`
  - **WHEN** `updateQuadrantRules` is asked for a team the viewer can't see
  - **THEN** the answer is `InvalidRules` naming `urgencyWindowDays`, not `TeamNotFound` <!-- verify: should an invisible team be reported before invalid input, so nothing about a team out of sight is checked? -->
- **Scenario: Person not on the team**
  - **WHEN** `setCapacity` is asked for Avengers with the id of someone neither a member nor holding its issues
  - **THEN** the answer is `UserNotFound` with "There's nobody with that id on Avengers." and that `userId`
- **Scenario: Issue id Linear can't take**
  - **WHEN** `overrideQuadrant` or `reassignIssue` is asked with `issueId: "not-an-issue"`, or with an issue the viewer can't see
  - **THEN** the answer is `IssueNotFound` with that `issueId`, without top-level errors
- **Scenario: Handing to someone off the team**
  - **GIVEN** Phil is on S.H.I.E.L.D. Ops, not Avengers
  - **WHEN** `reassignIssue` hands AVG-10 to Phil
  - **THEN** `data` is null, the error "There's nobody with that id on Avengers to hand AVG-10 to." is coded `BAD_USER_INPUT`, and nothing is changed in Linear

### Requirement: Success answers with the board after the change

A mutation's success payload SHALL carry what it changed and the board to redraw: `UpdateRulesSuccess` the team, `OverrideSuccess` and `ReassignSuccess` the issue and its team, `SetCapacitySuccess` and `TimeOffSuccess` the person and the team asked about; everything read through them MUST reflect the change, including for each of several mutations in one request.

- **Scenario: Two moves in one request**
  - **WHEN** one request places AVG-1 in Drop by hand and then hands it back to the rules
  - **THEN** the first answer's team shows it in Drop and the second's shows it back where the rules put it
- **Scenario: Saved but the board fails to read**
  - **GIVEN** Linear's rate limit runs out while the team's people are read after new rules are saved
  - **WHEN** `updateQuadrantRules` answers
  - **THEN** `data` is null with an error at `updateQuadrantRules.team.people`, while the rules are saved <!-- verify: should a saved change still answer UpdateRulesSuccess when only reading the board afterwards fails? -->

### Requirement: Changes tell the team's other boards

A mutation that changes something SHALL tell the open boards it affects to update: rules and hand placements their team, capacity and time off every team the viewer can see; a reassignment MUST leave that to Linear's webhook, and a mutation that changed nothing MUST tell no board.

- **Scenario: Rules and placements**
  - **WHEN** S.H.I.E.L.D. Ops' rules are changed, or AVG-1 is placed in Drop by hand
  - **THEN** only S.H.I.E.L.D. Ops' boards are told, or only Avengers'
- **Scenario: Capacity counts on every team**
  - **WHEN** Tony's capacity is set to 0.5, or time off is added for him, through Avengers
  - **THEN** both Avengers' and S.H.I.E.L.D. Ops' boards are told
- **Scenario: Reassigning or failing tells nobody here**
  - **WHEN** AVG-10 is handed to Wanda, or `overrideQuadrant` answers `IssueNotFound`
  - **THEN** no board is told by the mutation itself
