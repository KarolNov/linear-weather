# board/changes

## Purpose

Save the PM's changes from the board (a team's rules, where an issue sits, who has it, how much someone works, when they're away) one at a time, and redraw the board from the team board each change answers with, telling a change that was saved but couldn't be read back apart from one that failed.

## Requirements

### Requirement: Each change sent as a trusted document

The board SHALL send each change as a POST with a JSON body holding only the operation's trusted document id (`sha256:` and the hex SHA-256 of the operation's text) and its variables, never the query text, to `/graphql`, or to `/graphql?demo=true` on the demo.

- **Scenario: Only an id and variables go to the server** <!-- accepted -->
  - **WHEN** the PM saves a team's rules
  - **THEN** one POST reaches `/graphql` whose JSON body has exactly the keys `documentId` and `variables`, and the id names the rules update
- **Scenario: The demo's changes go to the demo endpoint** <!-- accepted -->
  - **WHEN** the same change is saved once on the demo and once signed in
  - **THEN** the first goes to `/graphql?demo=true` and the second to `/graphql`
- **Scenario: A reassignment names the issue and the person** <!-- accepted -->
  - **WHEN** the PM hands issue "i-1" to "u-wanda"
  - **THEN** the request's variables are `{ issueId: "i-1", userId: "u-wanda" }`, where placing it in Drop sends `{ issueId: "i-1", quadrant: "DROP" }` and handing a placed issue back to the rules sends only `{ issueId }` with the clear-override operation

### Requirement: One change at a time, in the order made

The board MUST send a change only after every change sent before it has answered, success or failure, so answers arrive in the order the PM made the changes and the demo, which rewrites its whole state from the `lw_demo` cookie each request carries, never loses one.

- **Scenario: The second change waits for the first**
  - **GIVEN** the PM places "i-1" in Drop and then hands "i-2" back to the rules before the first answers
  - **WHEN** the first change is still in flight
  - **THEN** only one request has reached the server, and the second goes out once the first has answered
- **Scenario: A failed change doesn't hold up the next**
  - **GIVEN** two changes in a row
  - **WHEN** the first answers HTTP 502
  - **THEN** the first fails and the second is still sent and succeeds

### Requirement: Redrawn from the team board each change answers with

Every change SHALL ask for the team's board back, including the team's own weather, and on success the board SHALL be redrawn from that answer with nothing worked out in the browser.

- **Scenario: A saved change redraws the board**
  - **WHEN** the server answers a reassignment with the team's board
  - **THEN** the change counts as saved and the board is drawn from that answer
- **Scenario: The answer carries the team's weather**
  - **WHEN** any change is sent
  - **THEN** it asks for the team's own weather back, not only each person's, so the sky can follow the change

### Requirement: Refusals passed on, with problems field by field

When the server refuses a change, the board SHALL treat it as not made and pass on the server's message, with any rule problems on the field they concern, falling back to "That didn't work. Please try again." when the refusal has no message.

- **Scenario: Invalid rules marked by field**
  - **WHEN** a rules update answers invalid with "Nope." and the problem "1 to 365 whole days." on `urgencyWindowDays`
  - **THEN** the change fails with the message "Nope." and that problem on that field
- **Scenario: A spent rate limit is a refusal with nothing to mark**
  - **WHEN** placing an issue answers that Linear is rate limited with "Try later."
  - **THEN** the change fails with "Try later." and no problems
- **Scenario: Time off already gone**
  - **WHEN** taking back time off answers "Tony Stark has no such time off; it may be gone already."
  - **THEN** the change fails with that message

### Requirement: Unexpected failures shown as one message

A network failure, an HTTP error status, or an error on the change itself (such as the database failing) SHALL fail the change with "Something went wrong. Please try again." and no problems.

- **Scenario: Top-level error**
  - **WHEN** the server answers no data and the error "Unexpected error."
  - **THEN** the change fails with "Something went wrong. Please try again."
- **Scenario: Server unreachable or erroring**
  - **WHEN** the server answers HTTP 502 "Bad Gateway"
  - **THEN** the change fails with "Something went wrong. Please try again."

### Requirement: Saved but unreadable told apart from failure

When the only errors in an answer sit below the change's own field (the change was made, but reading the board back failed, for instance on Linear's rate limit), the board SHALL count the change as saved with no board to redraw from, and tell the PM "That's saved, but the board can't show it yet. Reload the page to see it." instead of a failure. The same notice SHALL show when the answer carries a different team's board, as when the issue changed team in Linear since the page loaded.

- **Scenario: Reading the board back hit the rate limit**
  - **WHEN** placing an issue answers no data and the error "Rate limited." at the path overrideQuadrant → team → people
  - **THEN** the change counts as saved, the board isn't redrawn, and the PM sees "That's saved, but the board can't show it yet. Reload the page to see it."
- **Scenario: The answer is another team's board**
  - **GIVEN** the PM is on Avengers
  - **WHEN** a card's move answers with the Ops board
  - **THEN** the Avengers board isn't redrawn from it, and the PM sees the same saved notice

### Requirement: A run of moves stops at the first failure and plans again

The board SHALL make a run of reassignments one at a time, in order, each after the last has answered, ending on the board the last one answers with. At the first that fails it MUST stop without trying the rest, and read the team's board again (after any change already queued) to plan from where things stand. When that read fails it SHALL fall back to the newest board of that same team any answer carried, and with none the board shown stays.

- **Scenario: Every move made in order**
  - **WHEN** AVG-1 to wanda, AVG-2 to clint and AVG-3 to steve are made
  - **THEN** the three reassignments reach the server in that order, all three count as made, and the board is the one after AVG-3
- **Scenario: Stops at the failing move and reads again**
  - **GIVEN** AVG-2 to clint fails with "Linear's rate limit is spent for now; try again later."
  - **WHEN** the run is made
  - **THEN** the server gets AVG-1, then AVG-2, then a read of the team's board and no AVG-3, and the board is the one read
- **Scenario: Read again fails**
  - **GIVEN** AVG-2 fails and the team's board can't be read
  - **WHEN** the run is made
  - **THEN** the board is the one AVG-1's answer carried
- **Scenario: Newest board wins over the run's own**
  - **GIVEN** a card placed while the run is going answers between AVG-1 and AVG-2 with a newer board of the same team, AVG-2 fails, and the board can't be read
  - **WHEN** the run ends
  - **THEN** the board is the one the card's answer carried
- **Scenario: Never falls back to another team's board**
  - **GIVEN** the only board any answer carried is Ops's, from a rules change
  - **WHEN** the first move on Avengers fails and Avengers' board can't be read
  - **THEN** no board comes back, and the one shown stays

### Requirement: Other teams' boards dropped after a change to a person

A saved change to how much someone works or when they're away counts on every team they're on, so the board SHALL forget every other team's board it kept from earlier answers, keeping only this team's, and never fall back to those older boards afterwards.

- **Scenario: Capacity change forgets other teams**
  - **GIVEN** an earlier answer carried the Ops board
  - **WHEN** Tony's capacity is set to 0.5 on Avengers and saved, and later a move on Ops fails and Ops can't be read
  - **THEN** no Ops board comes back, and the one shown stays

### Requirement: A run of moves told in words

After a run of moves the board SHALL tell the PM how it went: one move made reads "<issue> is <name>'s now.", several read "Handed <issue> to <name>, … and <issue> to <name>. The board is planned again from here.", and a failure reads the moves made, then "Couldn't hand <issue> to <name>", then ", so the rest weren't made" only when moves came after it, then the failure's message. <!-- verify: weather/rebalance already claims these texts (Batch succeeds, A failure stops the rest); should they live there only, with this capability keeping just the last-move case? -->

- **Scenario: Two moves listed with "and"**
  - **WHEN** AVG-1 to wanda and AVG-2 to clint are made, then AVG-3 to steve fails with "Try later."
  - **THEN** the PM sees "Handed AVG-1 to wanda and AVG-2 to clint. Couldn't hand AVG-3 to steve. Try later."
- **Scenario: No rest when the last move fails**
  - **WHEN** the last move of a run fails
  - **THEN** the message doesn't say the rest weren't made
- **Scenario: An empty run** <!-- verify: a run with no moves words itself "Handed . The board is planned again from here." and, with no board to redraw, shows the saved notice; can that happen, and should it say nothing instead? -->
  - **WHEN** a run with no moves is made
  - **THEN** nothing reaches the server, and the PM sees "That's saved, but the board can't show it yet. Reload the page to see it."
