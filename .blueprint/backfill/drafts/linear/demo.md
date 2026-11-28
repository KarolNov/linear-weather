# linear/demo

## Purpose

A mocked Linear workspace that answers the same queries as Linear, with each visitor's changes kept in their own cookie.

## Requirements

### Requirement: The mocked workspace

The demo SHALL present a workspace "S.H.I.E.L.D." signed in as Nick Fury, with two teams: "Avengers" (AVG; Tony Stark, Steve Rogers, Natasha Romanoff, Bruce Banner, Thor Odinson, Clint Barton, Wanda Maximoff) and "S.H.I.E.L.D. Ops" (OPS; Phil Coulson, Maria Hill, Melinda May, Natasha Romanoff), all in New York's time zone.

- **Scenario: Signed in as Nick Fury** <!-- accepted -->
  - **WHEN** the board asks who is signed in
  - **THEN** it is Nick Fury of the S.H.I.E.L.D. workspace
- **Scenario: Fury is on no team, so the board opens on the first** <!-- accepted -->
  - **WHEN** the board lists the teams and the viewer's own teams
  - **THEN** it gets Avengers then S.H.I.E.L.D. Ops, and the viewer belongs to none
- **Scenario: Wanda has an empty plate** <!-- accepted -->
  - **WHEN** the Avengers' open issues are read
  - **THEN** none is Wanda's, though she is a member

### Requirement: Deterministic, relative to today

The demo MUST give the same issues every time for the same day, with due dates counted from today (the current UTC date, read on every request) and nothing random, so each issue lands in the same quadrant whatever the day.

- **Scenario: Tomorrow shifts every due date by a day** <!-- accepted -->
  - **GIVEN** the Avengers' issues read today
  - **WHEN** they are read tomorrow
  - **THEN** every due date is one day later, undated issues stay undated, and every issue's quadrant under the default rules is unchanged

### Requirement: The board's cases on show

With the default rules, the demo's issues SHALL show what a demo-giver walks through: Tony overloaded with 11 urgent issues, two due today and none overdue; Steve with 2 urgent, Natasha 4, Bruce 6, Clint 1; Thor's 7 undated issues as fog; every quadrant and every priority present; some issues unestimated and some unassigned; and the only overdue issue unassigned, so rebalancing can clear every storm. On Ops, Phil is in a storm today that one handover clears.

- **Scenario: Avengers' loads** <!-- accepted -->
  - **WHEN** the Avengers' 47 open issues are read with the default rules
  - **THEN** Tony has 11 urgent and none overdue, Steve 2, Natasha 4, Bruce 6, Clint 1, Thor 0 urgent with 7 undated, and Do, Schedule, Delegate and Drop all appear

### Requirement: Staged blockers, cycle and statuses

The demo SHALL stage relations, a current cycle and statuses that change nothing until a team opts in by its rules: Bruce's lab door blocks his Hulk containment protocol, Thor's coffee machine blocks Bruce's calming tea, and Tony's blueberries block only finished work; seven issues are in a current cycle that ends 10 days from today; Clint is "🌴 On vacation" until the end of the day after tomorrow in New York, and Maria is "🎧 Heads down" with no end.

- **Scenario: Blockers move only when a team counts them** <!-- accepted -->
  - **GIVEN** a team counts blockers as important
  - **WHEN** the Avengers' board is read
  - **THEN** the lab door moves from Delegate to Do and the coffee machine from Drop to Schedule, while the blueberries stay in Delegate
- **Scenario: The current cycle's issues** <!-- accepted -->
  - **WHEN** the teams' current-cycle issues are read
  - **THEN** they are AVG-1, AVG-2, AVG-4, AVG-16, AVG-34, AVG-43 and OPS-6, each with a cycle ending at midnight UTC 10 days after today
- **Scenario: Clint's vacation ends the day after tomorrow** <!-- accepted -->
  - **WHEN** Clint is read on 2026-10-18
  - **THEN** his status is "🌴 On vacation" and its last day in his time zone is 2026-10-20, while Maria's "🎧 Heads down" has no end time

### Requirement: Answers the same queries as Linear

The demo SHALL answer the board's queries in Linear's shapes, for the teams asked about only: the viewer, the teams, teams' members with their statuses, open issues paged by a cursor, issues with blocking relations, current-cycle issues, and an issue by id with its team, relations and cycle. Teams it doesn't know are left out, and a query it doesn't know is an error.

- **Scenario: Paged like Linear** <!-- accepted -->
  - **WHEN** the Avengers' open issues are read 20 at a time
  - **THEN** the pages hold 20, 20 and 7 issues, the last page has no next page, and together they are the team's issues in order
- **Scenario: Unknown teams are left out**
  - **WHEN** members are read for S.H.I.E.L.D. Ops and a team the demo doesn't have
  - **THEN** only S.H.I.E.L.D. Ops comes back, and open issues for an unknown team are none
- **Scenario: A cursor it didn't issue**
  - **WHEN** open issues are asked for after the cursor "abc"
  - **THEN** the request fails with "Not a demo cursor"

### Requirement: Reassigning within the team

The demo MUST hand an issue only to a member of the issue's team, failing as Linear does with "Entity not found: Issue" for an unknown issue and "Entity not found: User" for anyone else, and SHALL answer with the issue as it now stands; handing an issue back to whoever the demo gives it to forgets the handover.

- **Scenario: Handed over and back**
  - **GIVEN** AVG-10 is Tony's
  - **WHEN** a visitor hands it to Wanda, then back to Tony
  - **THEN** the first answer shows Wanda holding it and the handover is kept; after the second, Tony holds it and nothing is kept
- **Scenario: Not to someone off the team**
  - **WHEN** a visitor hands AVG-10 to Phil Coulson
  - **THEN** it fails with "Entity not found: User" and AVG-10 stays Tony's

### Requirement: Each visitor's changes in their own cookie

The demo MUST NOT keep a visitor's changes anywhere shared: their team rules (including away statuses, the Drop alert, and whether blockers count as important or the current cycle as urgent), hand placements, handovers, part-time capacities and time off SHALL be kept only in their own `lw_demo` cookie, lasting a year. Values that equal the defaults (default rules, full time, an issue handed back) are not kept.

- **Scenario: Read back what was saved**
  - **GIVEN** a visitor saves stricter Avengers rules, places AVG-1 in Drop, places AVG-2 in Do and clears it, hands AVG-10 to Wanda, sets Tony to 50%, and books time off for Tony
  - **WHEN** their next request reads the cookie
  - **THEN** the Avengers have those rules and Ops the defaults, AVG-1 is in Drop and AVG-2 has no placement, AVG-10 is Wanda's, Tony is at 50%, and his time off is there
- **Scenario: Back to the defaults keeps nothing**
  - **WHEN** a visitor sets their rules back to the defaults, Maria back to full time and their only time off is removed
  - **THEN** the cookie holds nothing saved
- **Scenario: Two visitors don't see each other's changes**
  - **GIVEN** one visitor places an issue in Drop
  - **WHEN** another visitor, without that cookie, opens the demo
  - **THEN** the issue is where the rules put it
- **Scenario: Cookie only when something changed**
  - **WHEN** a request changes nothing (only reads, hands back an issue never handed over, clears a placement never made, sets someone already full time to full time)
  - **THEN** the response sets no cookie; when it does change something, the response sets the cookie again for another year <!-- verify: the cookie's year is renewed only by a change, so a visitor who only looks loses their demo a year after their last change, not their last visit; is that intended? -->

### Requirement: The cookie always fits and degrades in part

The demo MUST keep the saved cookie within a browser's 4096 bytes a cookie, so that even the whole demo changed (every issue placed and handed over, both teams' rules at their limits, everyone part time with 8 stretches of 31 days off) is kept. Away statuses SHALL take whatever room is left, each team keeping as many of its list, from the start, as fit; everything else is kept whole. Time off longer than 31 days, or beyond 8 upcoming stretches a person, is not kept.

- **Scenario: The whole demo fits**
  - **GIVEN** every issue on both teams is placed and handed to Natasha, both teams' rules use the longest urgency window and 10 away statuses of 40 characters in 4-byte emoji, and everyone is at 33% with 8 stretches of 31 days off
  - **WHEN** the cookie is set
  - **THEN** it is at most 4096 bytes, and every rule and placement reads back, with only away statuses kept in part <!-- verify: away statuses that don't fit are dropped without telling the visitor; should the board say so? -->
- **Scenario: Away statuses with any characters**
  - **WHEN** Ops saves away statuses "🌴" and "Out.of~office!"
  - **THEN** both read back exactly
- **Scenario: Past time off is dropped**
  - **GIVEN** Tony's cookie holds time off for 2026-10-19 to 10-23 and 2026-11-26 to 11-27
  - **WHEN** it is read on 2026-10-24
  - **THEN** only the November stretch is there, and the next change writes the cookie without the October one

### Requirement: The cookie is checked as it is read

The demo MUST treat the cookie as the visitor's own input: anything in it that isn't valid rules, a quadrant, one of the demo's own teams, issues or people, a capacity it could have, or real days of time off no longer than 31 days, is dropped as if never set, keeping the rest. A cookie that isn't the demo's, from another format version, empty, or longer than 4096 bytes reads as nothing saved.

- **Scenario: Invalid entries dropped, valid ones kept**
  - **WHEN** a cookie holds valid Avengers rules alongside rules with a 0-day window, a 100% alert or an unknown team, AVG-1 placed in Schedule alongside placements by name, in upper case or for an unknown issue, AVG-10 handed to Wanda and AVG-11 to someone unknown, and Tony at 50% alongside Steve at 0% and Thor at 101%
  - **THEN** only the Avengers' rules, AVG-1 in Schedule, AVG-10 to Wanda and Tony at 50% are kept
- **Scenario: Time off that isn't real days dropped**
  - **WHEN** a cookie holds time off starting 2026-02-30, time off for an unknown person, and time off of 32 days or more
  - **THEN** none of it is kept, while 31 days from 2026-10-19 to 11-18 is
- **Scenario: A foreign cookie is ignored**
  - **WHEN** the cookie is JSON from elsewhere, from another format version, or too long
  - **THEN** the visitor sees the demo with nothing saved

### Requirement: Saves survive a rollback and a roll forward

A rule added to the cookie later SHALL be kept so that code from before it reads the rest of the visitor's saves intact, and code from after it reads a cookie from before it as that rule at its default.

- **Scenario: Older code keeps the rest of the rules**
  - **GIVEN** a visitor's Avengers rules count blockers as important
  - **WHEN** code from before that rule reads their cookie
  - **THEN** the Avengers' other rules read back intact, without the blockers rule
- **Scenario: A cookie from before the Drop alert**
  - **WHEN** a cookie saved before the Drop alert existed is read
  - **THEN** the team's rules are kept with the default Drop alert
