# linear/team-issues

## Purpose

Fetch every open issue, open blocker and current-cycle issue across several teams in paged queries, and tell whether an issue blocks open work and when its cycle ends.

## Requirements

### Requirement: Open issues across teams

Fetching open issues SHALL ask Linear, in one query for all the given teams, for every issue whose state is neither completed nor canceled, in pages of 250, returning each issue with what the board shows (id, identifier, title, url, due date, priority, estimate, state name and type, assignee) and its team.

- **Scenario: One query covers every team** <!-- accepted -->
  - **WHEN** open issues are fetched for teams "team-1" and "team-2"
  - **THEN** the first request asks for both teams at once, with a page size of 250 and no cursor
- **Scenario: Done work is left out** <!-- accepted -->
  - **GIVEN** a team has issues in completed and canceled states
  - **WHEN** its open issues are fetched
  - **THEN** none of those issues is returned
- **Scenario: Assignee carries their status** <!-- accepted -->
  - **WHEN** an open issue has an assignee
  - **THEN** it comes back with the assignee's id, name, avatar, status emoji, status label, status end and time zone

### Requirement: Open blockers across teams

Fetching open blockers SHALL ask Linear, in one query for all the given teams, for the open issues Linear says have blocking relations, in pages of 100, returning each with its id, its team and its first 20 relations with each related issue's state type.

- **Scenario: Blockers come in pages of 100** <!-- accepted -->
  - **WHEN** open blockers are fetched for "team-1"
  - **THEN** the first request asks for "team-1" with a page size of 100 and no cursor
- **Scenario: Blockers carry what they block** <!-- accepted -->
  - **WHEN** an open blocker is returned
  - **THEN** it carries up to 20 of its relations, each with its type and the related issue's state type, and whether it has more

### Requirement: Current-cycle issues across teams

Fetching current-cycle issues SHALL ask Linear, in one query for all the given teams, for the open issues in a cycle that is active now, in pages of 250, returning each with its id, its team and its cycle's end.

- **Scenario: Only issues in a running cycle** <!-- accepted -->
  - **GIVEN** a team has open issues in its active cycle, in a past cycle and in no cycle
  - **WHEN** its current-cycle issues are fetched
  - **THEN** only the issues in the active cycle come back, each with its team and the cycle's end time

### Requirement: Every page, or none

Each fetch MUST follow Linear's cursor until the last page and return the issues of all pages in order, and MUST fail rather than return a partial list when Linear says there are more but gives no cursor.

- **Scenario: Follows the cursor to the last page** <!-- accepted -->
  - **GIVEN** Linear answers ENG-1 and ENG-2, then ENG-3, then ENG-4 on its last page
  - **WHEN** open issues are fetched
  - **THEN** 3 requests are sent, the second with the first page's cursor and the third with the second's, and the result is ENG-1, ENG-2, ENG-3, ENG-4
- **Scenario: More pages but no cursor** <!-- accepted -->
  - **WHEN** Linear says there are more issues but gives no cursor
  - **THEN** the fetch fails with "Linear reported more issues but no cursor to fetch them"

### Requirement: Blocks open work

An issue SHALL count as blocking open work only when one of its read relations is of type "blocks" and the issue it blocks is neither completed nor canceled; when none is and the issue has more relations than were read, a warning naming the issue MUST be logged.

- **Scenario: Blocks an issue still open** <!-- accepted -->
  - **WHEN** an issue blocks one that is unstarted, or blocks one completed and one in triage
  - **THEN** it blocks open work
- **Scenario: Everything it blocks is done** <!-- accepted -->
  - **WHEN** an issue blocks one completed and one canceled issue
  - **THEN** it does not block open work
- **Scenario: Relations that aren't blocking** <!-- accepted -->
  - **WHEN** an issue's only relations are "related" and "duplicate", or it has none
  - **THEN** it does not block open work
- **Scenario: More relations than were read** <!-- accepted -->
  - **GIVEN** an issue has more than the 20 relations read
  - **WHEN** none of those read is an open block
  - **THEN** it does not block open work and a warning naming the issue is logged, while one whose read relations include an open block blocks open work with no warning

### Requirement: Cycle's last day

A cycle's last day SHALL be the UTC calendar day of its last moment, one millisecond before its end, and an issue's active cycle end SHALL be that day when its cycle is active now, and none otherwise.

- **Scenario: Cycle ending at midnight** <!-- accepted -->
  - **WHEN** a cycle ends at 2026-11-28T00:00:00Z
  - **THEN** its last day is 2026-11-27
- **Scenario: Cycle ending during the day** <!-- accepted -->
  - **WHEN** a cycle ends at 2026-11-28T05:00:00Z
  - **THEN** its last day is 2026-11-28
- **Scenario: Cycle not running** <!-- accepted -->
  - **WHEN** an issue has no cycle, or its cycle is not active
  - **THEN** it has no active cycle end
