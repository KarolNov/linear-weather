# weather/rebalance

## Purpose

Suggest reassignments, for today or for the weeks ahead, that clear rain and storms. Moves go one at a time from the busiest person to the least busy, each weighed against their capacity. Work held by someone away moves first, and nothing goes to someone overdue or away. The board asks the PM to confirm a batch, then makes the moves in Linear.

## Requirements

### Requirement: Move only while someone is overloaded

Rebalancing SHALL suggest moves, in the order to make them, only while someone present is under rain or in a storm by load. It SHALL stop once nobody is, or once no single move would help. Each issue SHALL be suggested at most once. When no metric is asked for, load SHALL be counted as the weather counts it (today) or as the forecast counts it (ahead).

- **Scenario: Busiest hands to least busy until even** <!-- accepted -->
  - **GIVEN** Ana, Ben and Cy hold 6, 1 and 2 urgent issues (team average 3)
  - **WHEN** today's moves are planned in issues
  - **THEN** Ana hands Ben one issue, then Ben another, then Cy one, leaving 3, 3 and 3, all "cloudy", and no move has a week
- **Scenario: Nobody overloaded, nothing to move** <!-- accepted -->
  - **WHEN** Ana holds 2 urgent issues and Ben 1
  - **THEN** no move is suggested
- **Scenario: A move that only swaps who is overloaded is not made** <!-- accepted -->
  - **GIVEN** Ana's urgent work is one 8-point issue, and Ben and Cy each hold 1 point
  - **WHEN** today's moves are planned in points
  - **THEN** no move is suggested

### Requirement: Pick the issue that evens the pair out most

Of the giver's movable issues, the move SHALL hand over the one that best evens out giver and taker for their capacities. With both full time, that is the one that leaves them closest. On a tie it SHALL prefer an issue that isn't important, then the lowest priority.

- **Scenario: Halving the gap in points** <!-- accepted -->
  - **GIVEN** Ana holds urgent issues of 1, 5 and 8 points, Ben 2 and Cy 4
  - **WHEN** today's moves are planned in points
  - **THEN** the first move hands Ana's 5-point issue to Ben, leaving them at 9 and 7
- **Scenario: Unimportant, low-priority work goes first** <!-- accepted -->
  - **GIVEN** Ana holds four urgent issues at priorities 1, 2, 3 and 4, Ben none and Cy one
  - **WHEN** today's moves are planned in issues
  - **THEN** the first move hands over Ana's priority-4 issue

### Requirement: Busiest and least busy for their capacity

Givers and takers SHALL be ranked by load per full-time week, and a giver is overloaded against their own fair share. Ties SHALL go to whoever comes first on the team. When the busiest has nothing that helps, the next busiest SHALL give, and when the least busy can't take an issue, the next least busy SHALL take it. <!-- verify: Is "whoever comes first on the team" (the board's order of people) the tie-break you want, or should ties be settled by something the PM can see? -->

- **Scenario: A part-timer can be the busiest**
  - **GIVEN** Ana works half time with 4 urgent issues, Ben holds 5 and Cy 3, so Ana is 1.67× her share and Ben 1.04×
  - **WHEN** today's moves are planned in issues
  - **THEN** the only move is Ana to Cy, the reason starts "Ana goes from 1.67× to 1.25× their share, Cy from", and Ana is left "cloudy", where with everyone full time nothing would move
- **Scenario: A part-timer takes only their share**
  - **GIVEN** Ana holds 6 urgent issues, Ben works half time with none, and Cy holds 3
  - **WHEN** today's moves are planned in issues
  - **THEN** Ana hands Ben 2 issues, where with Ben full time 3 moves would be suggested
- **Scenario: Next busiest gives when the busiest can't**
  - **GIVEN** Ana's 5 urgent issues are all overdue, Ben holds 4 not overdue, and Cy and Dee hold none
  - **WHEN** today's moves are planned in issues
  - **THEN** Ben hands one issue to Cy, then one to Dee

### Requirement: Overdue work stays and late people take nothing

Overdue issues SHALL stay with whoever holds them, unless that person is away. Nobody with an overdue issue SHALL be handed work, and a person who takes an overdue issue counts as running late from then on.

- **Scenario: Overdue stays and the late are skipped**
  - **GIVEN** Ana holds one overdue issue and 4 urgent ones, Ben holds one overdue issue, and Cy holds one urgent issue
  - **WHEN** today's moves are planned in issues
  - **THEN** every move goes from Ana to Cy, none moves Ana's overdue issue, and Ana stays in "storm" after each

### Requirement: Only members who can take work are handed it

Only members of the team SHALL be handed work. Someone who holds the team's issues but is no longer a member MAY still give.

- **Scenario: Nothing to someone off the team**
  - **GIVEN** Ana holds 6 urgent issues, Ben can't take work and holds none, and Cy holds one
  - **WHEN** today's moves are planned
  - **THEN** moves are suggested, and none of them goes to Ben

### Requirement: Work held by someone away moves first

Before any other move, all urgent work held by someone away SHALL be handed on, overdue issues included. The most pressing goes first: highest priority, then soonest due, undated last. Each issue SHALL go to whoever is least busy for their capacity at that point, even if nobody is overloaded. <!-- verify: The taker of an away person's overdue issue is then shown as "storm" and takes nothing more. Is that the intended outcome, or should overdue work from someone away be flagged instead of moved? -->

- **Scenario: Away person's overdue issue goes first**
  - **GIVEN** Ana is away until Oct 20, holding an overdue priority-1 issue and an urgent priority-2 issue, while Ben holds one urgent issue and Cy none
  - **WHEN** today's moves are planned in issues
  - **THEN** the overdue issue goes to Cy, with Ana shown "away" and no load, Cy "storm" at 0.0× → 1.0×, and the reason "Ana is away until Oct 20; Cy goes from 0.0× to 1.0× the team average"; then the other goes to Ben, because Cy is now running late

### Requirement: Nobody takes work while away

Nobody SHALL be handed an issue for a period they're away all of. Ahead, nobody SHALL be handed an issue that would still be urgent in any week they're away all of, even a week in which it can't be moved.

- **Scenario: Skipped for the week they're away**
  - **GIVEN** Ana has 4 issues turning urgent in week 3, Ben is away all of week 3, and Cy holds one such issue
  - **WHEN** the forecast's moves are planned in issues
  - **THEN** the only move is Ana to Cy in week 3
- **Scenario: Not handed work they'd hold through an absence**
  - **GIVEN** Ana is away all of week 3 and holds an issue placed in Do by hand with no due date, Ben is away all of week 1, and Cy is free
  - **WHEN** the forecast's moves are planned
  - **THEN** the only move hands it from Ana to Cy in week 3

### Requirement: Forecast heads storms off week by week

The forecast's moves SHALL start from the board as today's moves leave it. They SHALL settle each week in turn, from week 1 (this week) up to the horizon (4 weeks by default, 1 to 12 allowed). Each move SHALL be tagged with the week it heads a storm off in. Ahead, only work that isn't urgent yet but will be by that week's end SHALL move. The exception is work held by someone away all of that week, which moves whether or not it is urgent yet. Issues placed by hand stay where they were put. <!-- verify: The forecast always starts from today's moves as counted by default, even when the forecast is asked for in a different metric. Is that intended? -->

- **Scenario: Moved in the week the storm arrives**
  - **GIVEN** Ana holds 4 issues due Nov 18 (urgent from Nov 5), Ben one due Nov 30 and Cy one due Nov 18, so nothing moves today
  - **WHEN** the forecast's moves are planned in issues
  - **THEN** two of Ana's Nov 18 issues go to Ben in week 3, and Ben isn't left under rain
- **Scenario: No further than the horizon**
  - **GIVEN** Ana holds 4 issues due Dec 10 (urgent in week 6), Ben none and Cy one
  - **WHEN** the forecast's moves are planned over 4 weeks, and then over 6
  - **THEN** over 4 weeks nothing moves, and over 6 the first move is in week 6
- **Scenario: Starts after today's moves**
  - **GIVEN** Ana holds 4 urgent issues due Oct 31, Ben 3 due Nov 5 (urgent in week 1), and Cy and Dee none
  - **WHEN** today's moves are planned, and then the forecast's
  - **THEN** today Ana hands one each to Ben, Cy and Dee, and in week 1 Ben hands one to Ana and one to Cy
- **Scenario: Away for a week ahead**
  - **GIVEN** Ana is away all of week 3 and holds 2 issues due Nov 18, and Ben and Cy hold none
  - **WHEN** the forecast's moves are planned
  - **THEN** one goes to Ben and one to Cy in week 3, the first with the reason "Ana is away until Nov 6; Ben goes to 2.0× the team average"

### Requirement: Easing one week never unsettles another

A forecast move SHALL even out giver and taker over every week the issue weighs on, from when it turns urgent until it's due, taken together. In none of those weeks SHALL it leave the taker busier for their capacity than the giver was, including weeks already settled.

- **Scenario: Next least busy takes when the least busy would be buried later**
  - **GIVEN** Ana holds 4 issues due Nov 7, Ben one due Nov 7, and Wanda 4 due Nov 14
  - **WHEN** the forecast's moves are planned in issues
  - **THEN** Ana hands one to Ben in week 2 and Wanda one to Ben in week 3, and nothing goes to Wanda, though she is free in week 2
- **Scenario: A settled week stays settled**
  - **GIVEN** Ana, Ben, Cy and Dee each hold 2 issues due Nov 13, and Ana also holds 3 due Nov 14
  - **WHEN** the forecast's moves are planned in issues
  - **THEN** Ana hands one Nov 14 issue to Ben and one to Cy in week 3, and none of her Nov 13 issues moves

### Requirement: Each move says why, before and after

Each move SHALL give the giver's and taker's weather after it, and their load as a multiple of their fair share before and after. It SHALL also give a reason "\<giver> goes from \<x>× to \<y>× the team average, \<taker> from \<x>× to \<y>×". The reason SHALL say "their share" instead of "the team average" when either of them works part time. Moving off someone away, the reason SHALL be "\<giver> is away until \<date>; \<taker> goes from \<x>× to \<y>× …", with the giver's weather "away" and no load. It SHALL say "goes to \<y>×" when the taker had no share to compare with before, and "\<taker> takes it on" when there is no share at all.

- **Scenario: Full-time reason and loads**
  - **GIVEN** Ana, Ben and Cy hold 6, 1 and 2 urgent issues
  - **WHEN** the first move is read
  - **THEN** its reason is "Ana goes from 2.0× to 1.67× the team average, Ben from 0.33× to 0.67×", with Ana's load 2 → 1.67 and Ben's 0.33 → 0.67

### Requirement: The board makes the moves in Linear

The board's "Rebalancing \<team>" panel SHALL list the moves under "Now" and "Before the storm", with the latter grouped as "This week" and "Week \<n>". Each move SHALL have a "Hand over" button that reassigns that one issue in Linear at once, reading "Handing…" while it is in flight. "Make all of today's moves" SHALL ask "Make these \<n> moves in Linear?" (or "Make this move in Linear?") before making them one at a time, in order. A week's batch SHALL be offered only for the first week ahead, only once no moves are left for today, and only when that week has more than one move. A move that fails SHALL stop the rest, and the board SHALL then plan again from Linear as it stands. <!-- verify: A week with a single move ahead gets no batch button, only "Hand over". Is that what you want? -->

- **Scenario: Confirming a batch**
  - **GIVEN** today's plan has three moves
  - **WHEN** the PM presses "Make all of today's moves"
  - **THEN** the panel asks "Make these 3 moves in Linear?", lists each issue from giver to taker, and offers "Make them" and "Cancel"
- **Scenario: Batch succeeds**
  - **WHEN** AVG-1, AVG-2 and AVG-3 are handed to wanda, clint and steve
  - **THEN** the board says "Handed AVG-1 to wanda, AVG-2 to clint, and AVG-3 to steve. The board is planned again from here.", where a single move of AVG-1 says "AVG-1 is wanda's now."
- **Scenario: A failure stops the rest**
  - **GIVEN** a batch of three in which AVG-2 to clint fails with "Try later."
  - **WHEN** the batch is made
  - **THEN** the board says "Handed AVG-1 to wanda. Couldn't hand AVG-2 to clint, so the rest weren't made. Try later.", and AVG-3 is not handed over
- **Scenario: The first of many fails**
  - **WHEN** the first of three moves, AVG-1 to wanda, fails with "Try later."
  - **THEN** the board says "Couldn't hand AVG-1 to wanda, so the rest weren't made. Try later." <!-- verify: The test for this case is named as if the message wouldn't mention "the rest", but it does. Which wording do you want? -->
- **Scenario: Nothing to move**
  - **WHEN** neither list has a move
  - **THEN** "Now" reads "Nothing to move: nobody's urgent load is far above the average, or no one move would help." and "Before the storm" reads "Nothing to move ahead of time: no storm is coming that one move would head off."
- **Scenario: Someone stays in a storm**
  - **GIVEN** Ana holds 2 overdue issues and moves are suggested
  - **WHEN** the panel is open
  - **THEN** it notes "Ana (2 overdue) stays in a storm after these moves: overdue work stays with whoever has it. Finish it, or move its due date in Linear, to clear the storm."
