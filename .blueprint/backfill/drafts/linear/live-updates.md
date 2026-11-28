# linear/live-updates

## Purpose

Keep an open board current: re-send the team's board when it changes in Linear or on another board, or a new day starts, and reconnect when the stream ends.

## Requirements

### Requirement: A change reaches every board open on its team

A change announced for a team SHALL reach every board currently listening on that team, and no board listening on another team or no longer listening.

- **Scenario: Boards on the team hear the change** <!-- accepted -->
  - **GIVEN** two boards are open on team A and one on team B
  - **WHEN** team A is announced as changed
  - **THEN** both team A boards hear it and the team B board does not
- **Scenario: Stopped listener hears nothing** <!-- accepted -->
  - **GIVEN** a board stopped listening on team A
  - **WHEN** team A is announced as changed
  - **THEN** that board hears nothing, and isn't told it lost the channel

### Requirement: Changes settle into one update

The board's subscription SHALL re-send the board 1 second after a change, folding every further change in that second into the same update, and keeping at most one update waiting while the last is still being read.

- **Scenario: Burst of changes** <!-- accepted -->
  - **WHEN** three changes to the team arrive within a second
  - **THEN** the board is re-sent once
- **Scenario: Changes while the board is being read** <!-- accepted -->
  - **GIVEN** the board is still being read for the last update
  - **WHEN** two more changes settle meanwhile
  - **THEN** one more update follows, not two

### Requirement: Catch up on connecting

Once the subscription is listening on the team, it SHALL re-send the board once, settled like a change, for whatever changed before it could hear.

- **Scenario: First update after connecting** <!-- accepted -->
  - **WHEN** a board subscribes to its team and no change arrives
  - **THEN** the board is re-sent once, about a second after listening began, and not again until something happens

### Requirement: A new day re-sends the board

The subscription SHALL re-send the board one second after each UTC midnight, with or without changes.

- **Scenario: Midnight passes** <!-- accepted -->
  - **WHEN** the time reaches 1 second past the next UTC midnight
  - **THEN** the board is re-sent, and again a day later
- **Scenario: Wait to the next day** <!-- accepted -->
  - **WHEN** it is 23:59:00 UTC
  - **THEN** the next day's update comes 61 seconds later

### Requirement: Stream ends when the team can't be heard

The subscription SHALL end when it stops hearing the team's changes (its channel closed or failed), and fail when it can't start listening at all; when the board closes it, it SHALL stop listening.

- **Scenario: Channel lost** <!-- accepted -->
  - **GIVEN** a board is subscribed to its team
  - **WHEN** the team's channel closes
  - **THEN** the subscription ends
- **Scenario: Can't listen** <!-- accepted -->
  - **WHEN** the team's channel can't be reached as the subscription starts
  - **THEN** the subscription fails with that error
- **Scenario: Board closes the subscription** <!-- accepted -->
  - **WHEN** the board ends its subscription while waiting for an update
  - **THEN** it stops listening on the team

### Requirement: Browser applies its team's board

The browser SHALL subscribe to the team's board updates by the subscription's trusted document id and apply each update that carries the board of the team it asked for, with the day it was read on, skipping one whose board failed to read.

- **Scenario: Board update applied** <!-- accepted -->
  - **WHEN** an update arrives with today "2026-10-19" and team 1's board
  - **THEN** the page receives that board and day
- **Scenario: Failed read skipped** <!-- accepted -->
  - **WHEN** an update arrives with no board and a rate-limited error
  - **THEN** nothing is applied and the browser keeps listening

### Requirement: Browser reconnects with growing waits

When the server ends the stream, or a connection fails in a way the browser won't retry itself, the browser SHALL connect again after 5 seconds, doubling the wait after each further failure up to 5 minutes, and back to 5 seconds once a connection opens.

- **Scenario: Server ends the stream** <!-- accepted -->
  - **GIVEN** the browser is connected
  - **WHEN** the server ends the stream
  - **THEN** the browser closes it and connects again 5 seconds later
- **Scenario: Reconnect fails outright** <!-- accepted -->
  - **GIVEN** the browser reconnected after 5 seconds
  - **WHEN** that connection fails and closes before opening
  - **THEN** the next try comes 10 seconds later

### Requirement: Browser gives up on a refusal

The browser MUST stop listening for good, without reconnecting, when an update has no data at all or says the viewer is signed out, or when the board stops listening.

- **Scenario: Signed out** <!-- accepted -->
  - **WHEN** an update carries an unauthenticated error
  - **THEN** the browser closes the stream and never connects again, even after the server ends it
- **Scenario: Subscription refused** <!-- accepted -->
  - **WHEN** an update carries only errors, such as the team not being found
  - **THEN** the browser closes the stream and never connects again
- **Scenario: Board stops listening** <!-- accepted -->
  - **GIVEN** the server ended the stream and a reconnect is pending
  - **WHEN** the board stops listening
  - **THEN** the browser doesn't connect again
