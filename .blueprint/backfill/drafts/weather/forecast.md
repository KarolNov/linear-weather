# weather/forecast

## Purpose

Show each person's and the team's weather week by week ahead, for 1 to 12 weeks, as dated issues turn urgent: hand placements stay put, work leaves the load once it is due, undated work is fog, and time off lowers a week's capacity.

## Requirements

### Requirement: Horizon of 1 to 12 whole weeks

A forecast SHALL cover a whole number of weeks from 1 to 12, and MUST refuse any other horizon; the API refuses it as bad input with "A forecast covers 1 to 12 weeks."

- **Scenario: Horizon out of range is refused** <!-- accepted -->
  - **WHEN** a forecast is asked for 0, 13 or 1.5 weeks
  - **THEN** no forecast is made, and the API answers "A forecast covers 1 to 12 weeks." as bad user input

### Requirement: Weeks dated from today

Each forecast week SHALL run 7 days, the first starting today and each next one starting 7 days after the one before, whatever weekday today is; each week's weather is read as of its last day.

- **Scenario: Three weeks from a Sunday** <!-- accepted -->
  - **GIVEN** today is Oct 18, 2026
  - **WHEN** a 3-week forecast is made
  - **THEN** its weeks run Oct 18–24, Oct 25–31 and Nov 1–7

### Requirement: Dated work joins the load when it turns urgent

A dated issue SHALL count in a week's urgent load from the week in which the rules make it urgent (under the default rules, 13 days before it is due), and an issue urgent only for being in the current cycle MUST stop counting as urgent once that cycle ends.

- **Scenario: Work due mid-November arrives in the third week** <!-- accepted -->
  - **GIVEN** today is Oct 18, 2026 and Ana holds 2 High-priority issues due Nov 18 and 1 Low-priority issue due Nov 19, so all three turn urgent from Nov 5
  - **WHEN** a 4-week forecast is made
  - **THEN** Ana's load is 0, 0, 3, 3 and her weather is sunny, sunny, storm, storm
- **Scenario: Turning urgent past the horizon** <!-- accepted -->
  - **GIVEN** Ben holds an issue due Nov 30, which turns urgent Nov 17
  - **WHEN** a 4-week forecast is made from Oct 18
  - **THEN** that issue counts in none of the 4 weeks
- **Scenario: Cycle urgency ends with the cycle** <!-- accepted -->
  - **GIVEN** current-cycle issues are urgent, and an undated Low-priority issue is in a cycle ending Oct 27
  - **WHEN** it is projected to Oct 24 and to Oct 31
  - **THEN** it is in Delegate on Oct 24 and in Drop on Oct 31

### Requirement: Work leaves the load once due, unless already overdue

The forecast SHALL treat an issue due today or later as done once its due date is before the week's last day, so it leaves that week's load; an issue due on the week's last day MUST still count that week. Work already overdue today MUST stay in every week's load, and count as overdue, until it is done.

- **Scenario: Due on the week's last day** <!-- accepted -->
  - **GIVEN** today is Oct 18 and Ben holds one issue due Oct 24
  - **WHEN** a 2-week forecast is made
  - **THEN** Ben's load is 1 then 0
- **Scenario: Due mid-week is already done** <!-- accepted -->
  - **GIVEN** Cy holds one issue due Oct 19
  - **WHEN** a 2-week forecast is made from Oct 18
  - **THEN** Cy's load is 0 in both weeks
- **Scenario: Overdue work keeps the storm** <!-- accepted -->
  - **GIVEN** today is Oct 18 and Ana holds one issue due Oct 10
  - **WHEN** a 2-week forecast is made
  - **THEN** Ana is in a storm both weeks, and the second week's reason mentions "1 issue overdue"

### Requirement: Hand placements stay put

An issue placed in a quadrant by hand SHALL stay in that quadrant in every forecast week: placed in Do or Delegate it is urgent from today, placed in Schedule or Drop it never turns urgent; it MUST still leave the load once its due date has passed.

- **Scenario: Placed in Do counts from now until due** <!-- accepted -->
  - **GIVEN** today is Oct 18 and Ana's issue due Nov 10 was placed in Do by hand
  - **WHEN** a 4-week forecast is made
  - **THEN** Ana's load is 1, 1, 1, 0 and that issue is never listed as turning urgent
- **Scenario: Placed in Schedule never turns urgent** <!-- accepted -->
  - **GIVEN** Ana's issue due Oct 20, which the rules make urgent, was placed in Schedule by hand
  - **WHEN** a 4-week forecast is made from Oct 18
  - **THEN** it adds nothing to Ana's load in any week and is never listed as turning urgent

### Requirement: What turns urgent each week

Each person's and the team's week SHALL list the issues that turn urgent during that week, not those urgent already, soonest first and then by priority with "No priority" last, with a summary counting them by priority, highest first, as "\<n> \<Priority>-priority issue(s) … become(s) urgent" (unprioritized ones as "unprioritized issue"), or "Nothing new turns urgent" when there are none.

- **Scenario: Summary by priority** <!-- accepted -->
  - **GIVEN** Ana's 2 High-priority and 1 Low-priority issue turn urgent in the third week
  - **WHEN** a 4-week forecast is made from Oct 18
  - **THEN** her third week lists 3 issues turning urgent with the summary "2 High-priority issues and 1 Low-priority issue become urgent", and her first week says "Nothing new turns urgent"
- **Scenario: Already urgent is not new** <!-- accepted -->
  - **GIVEN** today is Oct 18 and Ana's only issue, due Oct 25, is urgent today
  - **WHEN** a 1-week forecast is made
  - **THEN** her first week lists nothing turning urgent
- **Scenario: Team week gathers everyone's arrivals** <!-- accepted -->
  - **GIVEN** only Ana has issues turning urgent in the third week, 2 High-priority ones
  - **WHEN** the team's forecast is read
  - **THEN** the team's third week summary is "2 High-priority issues become urgent"

### Requirement: Each week against that week's fair share

Each forecast week SHALL compare every person's projected urgent load with their fair share of that week's team load, scaled by capacity (1 when not given), as today's weather does. Someone holding undated work with nothing urgent projected MUST be fog that week.

- **Scenario: Half time over their share** <!-- accepted -->
  - **GIVEN** from the third week Ana (capacity 0.5) and Ben (full time) each hold 3 urgent issues
  - **WHEN** a 3-week forecast is made from Oct 18
  - **THEN** Ana's third week is rain with a team average of 4 and the reason "3 urgent issues at half time, 1.5× their share"
- **Scenario: Undated work is fog every week** <!-- accepted -->
  - **GIVEN** Ana holds only an undated issue and Ben one due Oct 20
  - **WHEN** a 2-week forecast is made from Oct 18
  - **THEN** Ana is fog in both weeks

### Requirement: Time off lowers a week's capacity

A week's capacity SHALL be lowered by the working days off in it, as capacity × working days present / 5, and someone off every working day of a week MUST be away that week and left out of its fair share.

- **Scenario: Off a whole week is away** <!-- accepted -->
  - **GIVEN** Ana and Ben each hold 3 issues urgent from Nov 5, and Ana is off Nov 2–6 and Nov 9–10
  - **WHEN** a 4-week forecast is made from Oct 18
  - **THEN** Ana's third week (Nov 1–7) is away with the reason "Away until Nov 10, holding 3 urgent issues", and the team's third week is a storm with the reason "Ana is away with 3 urgent issues"
- **Scenario: Two days off is 60% time** <!-- accepted -->
  - **GIVEN** the same team and time off
  - **WHEN** Ana's fourth week (Nov 8–14) is read
  - **THEN** it is rain with the reason "3 urgent issues at 60% time (2 days off), 1.33× their share"

### Requirement: One load metric across the horizon

When no metric is asked for, the forecast SHALL count load in points only if every issue urgent in any projected week is estimated, else in issues, and MUST use that one metric for every week.

- **Scenario: Unestimated work inside the horizon means issues** <!-- accepted -->
  - **GIVEN** Ana holds an estimated issue due Oct 24 and an unestimated one due Nov 18, urgent from Nov 5
  - **WHEN** a 4-week forecast is made from Oct 18 without a metric
  - **THEN** every week, the first included, counts in issues
- **Scenario: Unestimated work past the horizon still allows points** <!-- accepted -->
  - **GIVEN** the same issues
  - **WHEN** a 2-week forecast is made without a metric
  - **THEN** the weeks count in points

### Requirement: Team spread and worst week

Each team week SHALL read how evenly the projected urgent load is spread across the team, and the forecast SHALL name the team's worst week: the first week of the highest severity, ranked storm, then rain, then fog, then away and cloudy alike, then sunny; with no week worse than another, the first week. <!-- verify: should away and cloudy really rank the same, and fog below rain, when picking the worst week? -->

- **Scenario: Worst week is the first storm**
  - **GIVEN** Ana holds issues due Oct 24, Nov 18 and Nov 18, Ben two due Oct 24, and Cy one due Oct 24
  - **WHEN** a 4-week forecast is made from Oct 18
  - **THEN** the team's weeks are rain, sunny, storm, storm, the third week's reason is "Ana is in a storm", and the worst week is the third
