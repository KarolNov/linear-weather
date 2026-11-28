# linear/reassign

## Purpose

Hand an issue to someone else in Linear and read its team afresh for the rest of the request.

## Requirements

### Requirement: Assign in Linear

Reassigning SHALL ask Linear, in one request, to set the issue's assignee to the given person, and MUST answer with the updated issue as the matrix reads it (its card, blocking relations, cycle and team) without fetching it again.

- **Scenario: Handed to a teammate** <!-- accepted -->
  - **GIVEN** demo issue AVG-10 on the Avengers
  - **WHEN** it is reassigned to Wanda Maximoff
  - **THEN** Linear sees one reassign request, and the answer is AVG-10 assigned to Wanda with the Avengers as its team

### Requirement: Nothing when Linear didn't make the change

Reassigning MUST answer nothing when Linear reports the update did not succeed or returns no issue, and MUST pass on Linear's errors, such as an issue or person it doesn't know or a missing write permission.

- **Scenario: Linear reports no success** <!-- accepted -->
  - **WHEN** Linear answers the reassign with success false
  - **THEN** the answer is nothing and the team's work is not forgotten
- **Scenario: Linear refuses the change** <!-- accepted -->
  - **WHEN** Linear refuses the reassign because the viewer lacks write access
  - **THEN** reassigning fails with Linear's error

### Requirement: Team read afresh afterwards

After a successful reassign, the issue's team's work SHALL be forgotten, so the next read of it in the same request fetches its people and issues from Linear again.

- **Scenario: Two moves in one request** <!-- accepted -->
  - **GIVEN** Wanda Maximoff holds no Avengers issues due now
  - **WHEN** one request hands AVG-10 and then AVG-9 to Wanda, reading the team after each
  - **THEN** the team read after the first shows Wanda with 1 issue due now and after the second with 2
