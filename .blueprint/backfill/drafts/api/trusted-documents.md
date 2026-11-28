# api/trusted-documents

## Purpose

Off localhost, run only the board's own operations, sent by documentId, and refuse any other query.

## Requirements

### Requirement: Run a board operation by its documentId

A request that sends a documentId SHALL run the stored text of the board operation with that id, with the request's variables, as if that text had been sent as the query; the stored operations MUST include every operation the board has ever been built with, so a tab still running an older board keeps working.

- **Scenario: Board query by id off localhost**
  - **GIVEN** a deployed host, not localhost
  - **WHEN** the board's current Board operation is posted by its documentId with a null team id
  - **THEN** the answer is HTTP 200 with the viewer's name and no errors
- **Scenario: An older board's id still runs**
  - **GIVEN** a board operation's text has since changed, so it has a new documentId
  - **WHEN** a tab still running the older board sends the old documentId
  - **THEN** the old operation's stored text runs

### Requirement: Refuse a query of its own off localhost

A request that sends no documentId MUST be refused off localhost with the code PERSISTED_QUERY_ONLY and HTTP status 400, whatever query it sends; on localhost (by the request's host being localhost, 127.0.0.1 or [::1]) it SHALL run as sent. <!-- verify: Should "localhost" stay judged only by the request URL's host name, or also by something a proxy can't forge? -->

- **Scenario: Raw query refused off localhost**
  - **GIVEN** a deployed host, not localhost
  - **WHEN** a request posts the query `{ hello }` with no documentId
  - **THEN** it is refused with HTTP 400 and the code PERSISTED_QUERY_ONLY, and nothing runs
- **Scenario: Raw query runs on localhost**
  - **GIVEN** the request's host is localhost
  - **WHEN** a request posts a query of its own with no documentId
  - **THEN** the query runs as sent (still subject to the query limits)

### Requirement: Not both a documentId and a query

A request that sends both a documentId and a query MUST be refused with the code BAD_REQUEST and HTTP status 400, on localhost and off it.

- **Scenario: Id and query together**
  - **WHEN** a request posts the Board operation's documentId together with the query `{ hello }`
  - **THEN** it is refused with HTTP 400 and the code BAD_REQUEST, and neither runs

### Requirement: Refuse an unknown documentId

A documentId that is not a string, or is not the id of a stored board operation, MUST be refused with the code PERSISTED_QUERY_NOT_FOUND and HTTP status 400, naming the id it was sent.

- **Scenario: Unknown id**
  - **WHEN** a request posts the documentId `sha256:0000`
  - **THEN** it is refused with HTTP 400 and the code PERSISTED_QUERY_NOT_FOUND
- **Scenario: Non-string id** <!-- verify: A documentId of null is treated as an unknown id ("No document has the id null") rather than as absent; is that what you want? -->
  - **WHEN** a request posts a documentId that is a number or null instead of a string
  - **THEN** it is refused with HTTP 400 and the code PERSISTED_QUERY_NOT_FOUND, with the id shown as text in the message

### Requirement: documentId from the query string on GET

A GET request SHALL take its documentId from the URL's query string, so a browser's EventSource can open the board's subscription by id; a documentId in the request's parameters MUST win over one in the query string.

- **Scenario: Subscription streams by id over GET**
  - **GIVEN** a deployed host, not localhost
  - **WHEN** an event-stream GET carries the TeamWeather subscription's documentId and a team id in its query string
  - **THEN** the answer is HTTP 200 with content type text/event-stream, and the stream keeps itself alive until the first update
- **Scenario: Unknown id over GET**
  - **WHEN** an event-stream GET carries the documentId `sha256:0000` in its query string
  - **THEN** it is refused with HTTP 400
- **Scenario: Mutation id over GET refused**
  - **WHEN** a GET carries a mutation's documentId (such as OverrideQuadrant) in its query string, as a cross-site link could
  - **THEN** it is refused with HTTP 405, nothing changes and no cookie is set
