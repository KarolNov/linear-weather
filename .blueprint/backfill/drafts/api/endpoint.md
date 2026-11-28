# api/endpoint

## Purpose

The server's front door: `/health` and `/graphql` (GET and POST), taking GraphQL only as JSON, running the demo for `?demo=true` from the visitor's own cookie, telling clients about Linear's rate limit and rejected tokens with error codes, and offering GraphiQL on localhost only.

## Requirements

### Requirement: Health check

`GET /health` SHALL answer `{ "ok": true }` as JSON, without a session or a database.

- **Scenario: Health reports ok** <!-- accepted -->
  - **WHEN** `/health` is fetched
  - **THEN** the body is `{ "ok": true }`

### Requirement: GraphQL only as JSON

A POST to `/graphql` MUST be refused with status 415 and the text "Send GraphQL as application/json" unless its content type is `application/json` or `application/graphql+json` (parameters and case ignored), so a cross-site form can't run a mutation; a POST with no content type is refused too, and GET is not checked.

- **Scenario: JSON query answered** <!-- accepted -->
  - **WHEN** `{ hello }` is POSTed as `application/json`
  - **THEN** the answer is `{ "data": { "hello": "☀️" } }`
- **Scenario: Form bodies refused** <!-- accepted -->
  - **WHEN** a mutation is POSTed as `application/x-www-form-urlencoded`, `multipart/form-data; boundary=x` or `text/plain`
  - **THEN** the status is 415 and nothing runs

### Requirement: Demo from the visitor's cookie

A request to `/graphql?demo=true` (exactly `true`) SHALL answer from the mocked demo workspace, reading and saving the visitor's changes only in their `lw_demo` cookie, never in the server's database, so each visitor's demo is their own.

- **Scenario: Demo answers without signing in** <!-- accepted -->
  - **WHEN** `{ viewer { name } team(id: "demo-team-ops") { name } }` is sent with `?demo=true` and no session
  - **THEN** the viewer is "Nick Fury" and the team "S.H.I.E.L.D. Ops"
- **Scenario: Changes kept across reloads** <!-- accepted -->
  - **GIVEN** a visitor's browser sends back the cookies it is given
  - **WHEN** they drop `demo-issue-avg-1` by hand, widen the Avengers' urgency window to 30 days and then read the board
  - **THEN** the board shows a 30-day window and `demo-issue-avg-1` dropped by hand, without the server's database being touched once
- **Scenario: Visitors don't see each other's demo** <!-- accepted -->
  - **GIVEN** one visitor has dropped `demo-issue-avg-1` and handed `demo-issue-avg-10` to Wanda
  - **WHEN** a visitor without that cookie reads the board
  - **THEN** they see the default 14-day window, nothing dropped by hand, and `demo-issue-avg-10` still with Tony Stark

### Requirement: Demo cookie set only on a change

A demo response SHALL set the `lw_demo` cookie only when the request changed the visitor's demo, and then for a year, HttpOnly, SameSite=Lax, path `/`, and Secure when the request came over https.

- **Scenario: No cookie when nothing changed** <!-- accepted -->
  - **WHEN** a visitor only reads the demo board
  - **THEN** the response sets no cookie
- **Scenario: Changed demo saved for a year** <!-- accepted -->
  - **WHEN** a visitor's mutation changes the demo over https
  - **THEN** the response sets `lw_demo` with `Max-Age=31536000; Path=/; HttpOnly; Secure; SameSite=Lax`

### Requirement: Today by the UTC calendar

Every `/graphql` request SHALL judge dates against today's date in UTC, read when the request starts and read again for each update a subscription sends.

- **Scenario: Day turns at UTC midnight** <!-- accepted -->
  - **GIVEN** it is 23:30 on 2026-11-16 in New York (04:30 on 2026-11-17 UTC)
  - **WHEN** the board is read
  - **THEN** today is 2026-11-17

### Requirement: Linear's actionable errors carry a code

When Linear answers a field with a spent rate limit or a rejected token, that field's error SHALL carry code `RATE_LIMITED` with `resetAt` (when Linear says to retry, in milliseconds since the epoch) or code `UNAUTHENTICATED`, keeping the error's path and leaving the fields that worked in the answer.

- **Scenario: Rate limit spent on one field** <!-- accepted -->
  - **GIVEN** Linear answers the viewer but refuses the teams with its rate limit, resetting in a minute
  - **WHEN** `{ viewer { name } teams { name } }` is asked
  - **THEN** the data is `{ viewer: { name: "Ada" }, teams: null }` and the one error has path `["teams"]`, message "Linear's rate limit is spent for now", code `RATE_LIMITED` and that `resetAt`
- **Scenario: Rejected token reported** <!-- accepted -->
  - **GIVEN** Linear rejects the session's token
  - **WHEN** a query reads the teams
  - **THEN** the error has path `["teams"]`, message "Linear rejected the session; sign in again" and code `UNAUTHENTICATED`

### Requirement: A rejected token signs the visitor out once

When Linear rejects a signed-in visitor's token, the server SHALL forget that session's stored tokens, once per request however many of its Linear calls fail together, so the next page shows the sign-in; the session cookie itself is left in the browser.

- **Scenario: Concurrent failures forget the session once** <!-- accepted -->
  - **GIVEN** a query makes several Linear calls and Linear rejects the token on each
  - **WHEN** they fail
  - **THEN** the session's tokens are deleted once, every failed field reports `UNAUTHENTICATED`, and the next request is signed out

### Requirement: Other errors masked

Any other error a resolver throws MUST reach the client as a generic "Unexpected error." without its message or details, as on any GraphQL server that masks errors.

- **Scenario: Unexpected error hides its message** <!-- accepted -->
  - **GIVEN** a resolver fails with "database timed out"
  - **WHEN** its field is asked for
  - **THEN** the client sees "Unexpected error." and not "database timed out"

### Requirement: Expected Linear errors not logged

The server SHALL leave a spent rate limit and a rejected token out of its error log, since the client already gets them with a code, and log every other masked error.

- **Scenario: Rate limit kept out of the log** <!-- accepted -->
  - **WHEN** a field fails on Linear's rate limit
  - **THEN** nothing is written to the error log for it, while an unexpected failure in the same query is logged

### Requirement: GraphiQL on localhost only

A browser opening `/graphql` SHALL get GraphiQL only when the host is `localhost`, `127.0.0.1` or `[::1]`; anywhere else it MUST NOT, since off localhost only the board's own operations run.

- **Scenario: GraphiQL on localhost** <!-- accepted -->
  - **WHEN** `http://localhost/graphql` is fetched accepting `text/html`
  - **THEN** the page is GraphiQL
- **Scenario: No GraphiQL when deployed** <!-- accepted -->
  - **WHEN** the deployed `/graphql?demo=true` is fetched accepting `text/html`
  - **THEN** the page has no GraphiQL
