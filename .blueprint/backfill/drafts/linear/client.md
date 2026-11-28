# linear/client

## Purpose

Send a typed query to Linear within its rate limit, backing off and retrying when the budget is spent, and tell auth, forbidden, invalid-input and rate-limit failures apart.

## Requirements

### Requirement: One typed query, one POST

The client SHALL send each query as a POST to Linear's GraphQL endpoint with the caller's authorization header and a JSON body of the query text and its variables, and return the response's data.

- **Scenario: Sends the query and returns its data** <!-- accepted -->
  - **GIVEN** a client holding the authorization "Bearer token"
  - **WHEN** it sends the query "query Hello { viewer { id } }" and Linear answers with data `{ viewer: { id: "u1" } }`
  - **THEN** the request went to https://api.linear.app/graphql with authorization "Bearer token" and that query text, and the caller gets `{ viewer: { id: "u1" } }`

### Requirement: Rate limit read from every response

After every request the client SHALL record Linear's view of the budget from the response headers: the query's complexity, requests remaining, complexity points remaining, and the reset time as the later of the requests and complexity resets, each unknown when its header is missing or not a number.

- **Scenario: Reads the rate-limit headers** <!-- accepted -->
  - **GIVEN** Linear answers with complexity 12, 4,999 requests remaining, 1,999,988 points remaining, a requests reset 1 second before T and a complexity reset at T
  - **WHEN** the request completes
  - **THEN** the client's rate limit reads complexity 12, 4,999 requests and 1,999,988 points remaining, reset at T
- **Scenario: Missing headers are unknown** <!-- accepted -->
  - **WHEN** Linear answers without rate-limit headers
  - **THEN** each of those values reads as unknown, and no reset time is known

### Requirement: Wait for the budget before sending

Before sending, the client MUST wait until Linear's budget, refilling at 5,000 requests and 2,000,000 complexity points an hour, covers one more request and what this same query cost last time, where a query with a page size counts separately for each page size.

- **Scenario: Waits for one request when the request budget is spent** <!-- accepted -->
  - **GIVEN** Linear's last answer said 0 requests remain
  - **WHEN** the next query is sent
  - **THEN** the client waits 720 ms before sending it
- **Scenario: Waits for a query it has seen cost more** <!-- accepted -->
  - **GIVEN** a query last cost 1,000 points and Linear said 500 points remain
  - **WHEN** the same query is sent again
  - **THEN** the client waits 900 ms before sending it
- **Scenario: Cost is remembered per page size** <!-- accepted -->
  - **GIVEN** a query with a page size of 10 last cost 1,000 points and 500 points remain
  - **WHEN** the same query is sent with a page size of 1, which has not been seen
  - **THEN** it goes out without waiting
- **Scenario: First request goes out at once** <!-- accepted -->
  - **WHEN** a client that has never sent a request sends one
  - **THEN** it is sent without waiting

### Requirement: Give up on a wait longer than 5 seconds

When the budget would take more than 5 seconds to cover the query, the client MUST fail with a rate-limit error carrying the last-known reset time, without sending the query.

- **Scenario: Far from covering the query** <!-- accepted -->
  - **GIVEN** a query last cost 9,000 points, 0 points remain, and the budget resets at T
  - **WHEN** the same query is sent again
  - **THEN** it fails with a rate-limit error whose reset time is T, and no second request reaches Linear

### Requirement: Back off and retry when rate limited

When Linear answers that the rate limit is spent, the client SHALL retry up to 3 times, waiting at least 250 ms, 500 ms and 1 s before the retries (longer if the budget needs it), and then fail with a rate-limit error carrying Linear's reset time.

- **Scenario: Retries until it succeeds** <!-- accepted -->
  - **GIVEN** Linear answers rate limited twice and then with data
  - **WHEN** a query is sent
  - **THEN** 3 requests reach Linear, the client waits 250 ms and then 500 ms between them, and the caller gets the data
- **Scenario: Gives up after 3 retries** <!-- accepted -->
  - **GIVEN** Linear answers rate limited every time, with a reset at T
  - **WHEN** a query is sent
  - **THEN** 4 requests reach Linear and the caller gets a rate-limit error whose reset time is T
- **Scenario: Other failures are not retried** <!-- accepted -->
  - **WHEN** Linear answers with an auth, forbidden, invalid-input or other error
  - **THEN** the client fails after that one request, without retrying

### Requirement: Failures told apart

The client SHALL raise a distinct error for each kind of failure, checked in this order: an auth error for HTTP 401 or an authentication error code, a rate-limit error for a rate-limited code, a forbidden error for a forbidden code, an invalid-input error for an error of type "invalid input", and otherwise a general "Linear API error" naming Linear's messages.

- **Scenario: Revoked credentials** <!-- accepted -->
  - **WHEN** Linear answers with an error coded AUTHENTICATION_ERROR, or with HTTP 401
  - **THEN** the caller gets an auth error saying Linear rejected the access token
- **Scenario: Token without the write scope** <!-- accepted -->
  - **WHEN** Linear answers "Invalid scope: `write` required" coded FORBIDDEN
  - **THEN** the caller gets a forbidden error, "Linear refused: Invalid scope: `write` required"
- **Scenario: Input Linear can't take** <!-- accepted -->
  - **WHEN** Linear answers "Argument Validation Error" of type "invalid input"
  - **THEN** the caller gets an invalid-input error, "Linear can't take that input: Argument Validation Error"
- **Scenario: Other GraphQL errors** <!-- accepted -->
  - **WHEN** Linear answers with the error "Entity not found" and no code
  - **THEN** the caller gets "Linear API error: Entity not found"
- **Scenario: Response that isn't JSON** <!-- accepted -->
  - **WHEN** Linear answers HTTP 503 with an HTML page
  - **THEN** the caller gets "Linear API error: HTTP 503 with no JSON body"
- **Scenario: Error status with data and no errors** <!-- accepted -->
  - **WHEN** Linear answers with a non-401 error status but a JSON body that has data and no errors
  - **THEN** the caller gets the data as if the request succeeded
