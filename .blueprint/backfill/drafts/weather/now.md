# weather/now

## Purpose

Each person's weather today (sunny, cloudy, rain, storm, fog, away) from their urgent Do + Delegate load against their fair share, and how evenly the team's urgent load is spread; overdue urgent work is a storm.

## Requirements

### Requirement: Urgent load in points or issues

A person's urgent load SHALL be what they hold in Do and Delegate only, counted in estimate points when every urgent issue the team's people hold is estimated, and in issues otherwise (including when nobody holds anything urgent).

- **Scenario: Do and Delegate only** <!-- accepted -->
  - **GIVEN** someone holds a Do issue estimated at 3, a Delegate issue at 5 and a Schedule issue at 3
  - **WHEN** their urgent load is read
  - **THEN** it is 8 in points and 2 in issues
- **Scenario: One unestimated urgent issue switches the team to issues** <!-- accepted -->
  - **GIVEN** one person's Do issue is estimated at 3 and another's Do issue has no estimate
  - **WHEN** the team's metric is chosen
  - **THEN** load is counted in issues, while estimates missing only on Schedule or Drop work leave points in play

### Requirement: Load that can't be measured

A person's urgent load MUST be unknown when it is counted in points and any of their urgent issues is unestimated, or when they hold nothing urgent but some of their Schedule or Drop work has no due date; nothing urgent and every other issue dated MUST read as a known load of 0.

- **Scenario: Only undated work** <!-- accepted -->
  - **GIVEN** someone holds just a High priority issue with no due date
  - **WHEN** the team's weather is read
  - **THEN** their weather is fog with the reason "Nothing urgent, but some work has no due date", while someone holding just a High priority issue due in six weeks has a known load of 0
- **Scenario: Urgent work estimated at 0 points** <!-- accepted -->
  - **GIVEN** counting points, someone holds two Do issues estimated at 0
  - **WHEN** the team's weather is read
  - **THEN** their load is 0, their weather is sunny and the reason is "2 urgent issues, estimated at 0 points"

### Requirement: Fair share from the team's measured load

A person's fair share SHALL be the team's urgent load per full-time person (everyone present whose load could be measured, over their capacities added up) times their own capacity; people whose load is unknown, and anyone away, MUST be left out of it.

- **Scenario: Unknown load left out of the average** <!-- accepted -->
  - **GIVEN** in issues, Tony holds 4 urgent, Steve 2, Wanda none and Thor only undated work
  - **WHEN** the team's weather is read
  - **THEN** the team average is 2 ((4 + 2 + 0) / 3), Tony is storm, Steve cloudy, Wanda sunny and Thor fog, and the team is storm with load 4 and the reason "Tony is in a storm"
- **Scenario: Part-time share** <!-- accepted -->
  - **GIVEN** Ana at half time and Ben full time each hold 6 urgent issues and Cy holds 3
  - **WHEN** the team's weather is read
  - **THEN** the team average is 6 per full-time person (15 over 2.5), Ana's share is 3 and she is storm with the reason "6 urgent issues at half time, 2.0× their share", Ben is cloudy and Cy sunny
- **Scenario: Unmeasured capacity left out** <!-- accepted -->
  - **GIVEN** Ana full time and Ben at half time each hold 2 urgent issues, and Thor at half time holds only undated work
  - **WHEN** the team's weather is read
  - **THEN** the team average is 4 over 1.5 (about 2.67), not 4 over 2, and Ana is cloudy, Ben rain, Thor fog

### Requirement: Weather by ratio to fair share

A person whose load is measured and above 0 SHALL be storm when their load over their fair share is above 1.5, rain above 1.25, sunny below 0.75 and cloudy otherwise, reading the ratio rounded to hundredths as the reason shows it; a load of 0 MUST be sunny.

- **Scenario: Threshold edges against a share of 10** <!-- accepted -->
  - **WHEN** loads of 7, 7.5, 12.5, 13, 15 and 15.1 are read against a share of 10
  - **THEN** they are sunny, cloudy, cloudy, rain, rain and storm
- **Scenario: Rounded ratio decides** <!-- accepted -->
  - **WHEN** a load of 15.04 is read against a share of 10 (1.504, shown as "1.5×")
  - **THEN** the weather is rain, not storm

### Requirement: Overdue urgent work is a storm

A person holding any Do or Delegate issue past its due date MUST be storm however light their load, including when their load can't be measured, and an overdue issue moved by hand from Do to Delegate MUST still count as overdue.

- **Scenario: Late at an average load** <!-- accepted -->
  - **GIVEN** counting points, Natasha holds one overdue Do issue estimated at 1 and Bruce one Do issue at 1
  - **WHEN** the team's weather is read
  - **THEN** Natasha is storm with the reason "1 urgent point, 1.0× the team average; 1 issue overdue"

### Requirement: Fog with nobody to compare with

A person with urgent load MUST be fog when fewer than two people present could be measured, with the reason "<load>, nobody else to compare with".

- **Scenario: Only one person measurable** <!-- accepted -->
  - **GIVEN** counting points, Tony holds a Do issue estimated at 40 and Thor only undated work
  - **WHEN** the team's weather is read
  - **THEN** Tony is fog with no team average and the reason "40 urgent points, nobody else to compare with"

### Requirement: Away all of the period

Someone away all of the period SHALL have weather away whatever they hold, with the reason naming their absence and, when they hold urgent work, "holding <n> urgent issue(s)" with "(<n> overdue)" when some is late.

- **Scenario: Away holding urgent work** <!-- accepted -->
  - **GIVEN** Ana is away until Oct 20 holding 2 Do issues and 1 overdue Delegate issue, while Ben and Cy each hold 2 urgent issues
  - **WHEN** the team's weather is read
  - **THEN** Ana is away with the reason "Away until Oct 20, holding 3 urgent issues (1 overdue)", the team average is 2, and Ben and Cy are cloudy
- **Scenario: Away with nothing urgent** <!-- accepted -->
  - **GIVEN** Ana is away until Oct 20 holding only work due in six weeks
  - **WHEN** the team's weather is read
  - **THEN** her reason is just "Away until Oct 20"

### Requirement: Person's reason in plain words

A person's reason SHALL read "<load> urgent issue(s)|point(s)", then their staffing when not plainly full time (" at half time", " at 60% time", " (2 days off)"), then ", <ratio>× the team average" (or "their share" when their staffing is named), then "; <n> issue(s) overdue" when some is late; ratios show to hundredths with a whole number given one decimal, e.g. "2.0×", "1.6×", "0.64×". Nothing urgent MUST read "Nothing urgent", and an unknown load "Not every urgent issue is estimated" or "Nothing urgent, but some work has no due date", led by "<n> issue(s) overdue; " when some is late. <!-- verify: a fractional load shows to one decimal ("2.5 urgent points") while its ratio shows to hundredths; is that the wording you want? -->

- **Scenario: Other capacity with days off**
  - **GIVEN** Ana works 60% time after 2 days off and holds 3 urgent issues, and Ben full time holds 2
  - **WHEN** the team's weather is read
  - **THEN** Ana's reason is "3 urgent issues at 60% time (2 days off), 1.6× their share" and Ben's "2 urgent issues, 0.64× the team average"

### Requirement: Team weather is as stormy as its worst

The team SHALL be storm when someone away holds urgent work, someone is in a storm by load, or someone has overdue work, and rain when nobody is storm but someone is rain; its reason MUST list, joined by "; ", each "<name> is away with <n> urgent issue(s)", then "<names> is/are in a storm" for storms by load, then "<names> has/have overdue work" for storms from overdue work alone. When the only storms are overdue work and nobody is away holding urgent work, the reason MUST add "<names> is/are under rain" for anyone rain (by load, including the late), or "nobody is overloaded" when nobody is and every late load is measured. <!-- verify: someone late whose load is also rain is named twice, e.g. "Natasha has overdue work; Natasha is under rain"; keep? --> <!-- verify: when someone away holds urgent work, the reason never adds "under rain" or "nobody is overloaded"; intended? --> <!-- verify: the team's overdue count includes overdue work held by people who are away; intended? -->

- **Scenario: Late but nobody overloaded**
  - **GIVEN** Natasha's only urgent issue is overdue and her load alone is 1.0× the average
  - **WHEN** the team's weather is read
  - **THEN** the team is storm with the reason "Natasha has overdue work; nobody is overloaded"
- **Scenario: Load storm and late storm told apart**
  - **GIVEN** in issues, Natasha holds 1 overdue Do issue, Tony 4 urgent and Bruce and Steve nothing (average 1.25)
  - **WHEN** the team's weather is read
  - **THEN** the reason is "Tony is in a storm; Natasha has overdue work"
- **Scenario: Late beside rain**
  - **GIVEN** counting points, Natasha holds an overdue Do issue at 1, and A, B and C hold 9, 7 and 7 (average 6)
  - **WHEN** the team's weather is read
  - **THEN** the team is storm with the reason "Natasha has overdue work; A is under rain"
- **Scenario: Late load can't be measured**
  - **GIVEN** counting points, Natasha's only urgent issue is overdue and unestimated, and A and B each hold 5
  - **WHEN** the team's weather is read
  - **THEN** the reason is "Natasha has overdue work", without "nobody is overloaded"
- **Scenario: Away holding work storms the team**
  - **GIVEN** Ana is away holding 1 urgent issue, Ben holds 1 overdue Do issue and Cy 1 urgent issue
  - **WHEN** the team's weather is read
  - **THEN** the team is storm with the reason "Ana is away with 1 urgent issue; Ben has overdue work"
- **Scenario: Rain names everyone under it**
  - **GIVEN** counting points, A and B hold 14, C and D 10 and E 7 (average 11)
  - **WHEN** the team's weather is read
  - **THEN** the team is rain with the reason "A and B are under rain"
- **Scenario: Busiest by capacity**
  - **GIVEN** Ana at quarter time holds 3 urgent issues and Ben and Cy full time hold 4 each
  - **WHEN** the team's weather is read
  - **THEN** the team is storm with load 3 and the reason "Ana is in a storm"

### Requirement: Team calm, cloudy or fog

With no storm or rain on the team, it SHALL be sunny with "Nothing urgent on anyone's plate" when the busiest present person's load is 0; otherwise fog when there is no team average, with "Everyone is away", "Everyone but <name> is away", "Nobody's urgent load can be measured" or "Only one person's urgent load can be measured"; otherwise sunny with "Urgent load is spread evenly" when nobody is sunny, and cloudy with "<names> has/have room while others carry the load" when someone is. <!-- verify: "Nothing urgent on anyone's plate" wins even when someone else's load can't be measured (fog); intended? --> <!-- verify: someone sunny with 0 urgent load while others are cloudy makes the team cloudy, but a team where everyone is between 0.75× and 1.25× reads "spread evenly"; is sunny-for-the-team meaning "nobody has room" right? -->

- **Scenario: Spread evenly**
  - **GIVEN** counting points, A, B and C hold 4, 5 and 6
  - **WHEN** the team's weather is read
  - **THEN** the team is sunny with the reason "Urgent load is spread evenly"
- **Scenario: Some have room**
  - **GIVEN** in issues, A and B hold 2 urgent issues each and C holds 1
  - **WHEN** the team's weather is read
  - **THEN** the team is cloudy with the reason "C has room while others carry the load"
- **Scenario: Nothing urgent anywhere**
  - **GIVEN** the only person holds only work due in six weeks
  - **WHEN** the team's weather is read
  - **THEN** the team is sunny with the reason "Nothing urgent on anyone's plate"
- **Scenario: Everyone but one away**
  - **GIVEN** Ana is away with nothing urgent and Ben holds 1 urgent issue
  - **WHEN** the team's weather is read
  - **THEN** the team is fog with the reason "Everyone but Ben is away", and with Ben away too, "Everyone is away"
- **Scenario: Nobody measurable**
  - **GIVEN** the only person holds only undated work, or the team has nobody
  - **WHEN** the team's weather is read
  - **THEN** the team is fog with no load and no team average
