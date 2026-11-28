# board/shell

## Purpose

The signed-in board page: who is signed in, the team's header with its weather, backlog-rot flag and controls, each person's matrix, and the page-wide coordination of every change made on it (redrawing from its answer, a spoken status, where the keyboard goes, a failure alert, a locked batch) along with live updates and the rebalance panel docked beside the people on wide screens.

## Requirements

### Requirement: Who is signed in, and a way out

The page header SHALL show the workspace's name, the viewer's avatar and name in a group labelled "Signed in as <name>", and a "Sign out" button that posts to `/auth/logout`; in the demo the button reads "Exit demo" and goes to `/` without posting.

- **Scenario: Signed in to a real workspace** <!-- accepted -->
  - **GIVEN** Nick Fury is signed in to the workspace "S.H.I.E.L.D."
  - **WHEN** the board loads
  - **THEN** the header shows "S.H.I.E.L.D.", a group labelled "Signed in as Nick Fury", and a "Sign out" button that posts to `/auth/logout`
- **Scenario: Leaving the demo** <!-- accepted -->
  - **GIVEN** the board is showing the demo workspace
  - **WHEN** the PM presses "Exit demo"
  - **THEN** the browser goes to `/` with a plain GET, since there is no session to end

### Requirement: Team header

Above the people the board SHALL show the team's name as the page heading, a line saying "Open issues by person, soonest due first." (or "Nobody on this team has open issues." when nobody has any), a chip labelled "Team weather: <weather>." with the team's weather reason, and, only when the team's backlog is rotting, a "Backlog rot:" chip with its reason and the advice "Close what nobody will do, or give it a priority or a due date." The page's sky follows the team's weather.

- **Scenario: A team in a storm** <!-- accepted -->
  - **GIVEN** the Avengers' weather is a storm because "Tony Stark is in a storm"
  - **WHEN** the board loads
  - **THEN** the heading reads "Avengers", the weather chip says "Tony Stark is in a storm", and the sky shows a storm
- **Scenario: Backlog rotting** <!-- accepted -->
  - **GIVEN** the team's backlog is rotting with the reason "5 of 10 open issues (50%) are in Drop"
  - **WHEN** the board loads
  - **THEN** a chip reads "Backlog rot: 5 of 10 open issues (50%) are in Drop. Close what nobody will do, or give it a priority or a due date."

### Requirement: Team controls

Beside the team's name the board SHALL offer, in this order: the team picker, only when the viewer can see more than one team; a "Rebalance" toggle that shows the number of suggested moves (today's and the forecast's) when there are any; an "Expand all" / "Collapse all" button, only when someone has open issues; and a "Sorting rules" toggle. Each toggle reports whether its panel is expanded. On phones the last two keep only their icons, with their labels kept for screen readers and as a tooltip.

- **Scenario: One team only** <!-- accepted -->
  - **GIVEN** the viewer can see only the Avengers
  - **WHEN** the board loads
  - **THEN** there is no team picker
- **Scenario: Moves waiting** <!-- accepted -->
  - **GIVEN** the team has 2 suggested moves for today and 1 for the weeks ahead
  - **WHEN** the board loads
  - **THEN** the Rebalance button shows 3, and its name reads "Rebalance" followed by the count 3
- **Scenario: Opening the rules** <!-- accepted -->
  - **WHEN** the PM presses "Sorting rules"
  - **THEN** the rules panel opens above the people and the button reports itself expanded; pressed again, the panel closes

### Requirement: Each person's matrix

The board SHALL show a matrix for each of the team's people in the order the server gives them, then one for the team's unassigned issues only when there are any, leaving out anyone the server sent without a matrix, weather or forecast. Every matrix's issue lists start shut; "Expand all" opens every list that has issues and turns into "Collapse all", which shuts them again.

- **Scenario: Unassigned issues last**
  - **GIVEN** the team has Tony and Bruce, and 2 unassigned issues
  - **WHEN** the board loads
  - **THEN** Tony's matrix, Bruce's, then the unassigned issues' matrix are shown, each with its lists shut
- **Scenario: Expand all, then collapse**
  - **GIVEN** Tony has open issues and every list is shut
  - **WHEN** the PM presses "Expand all"
  - **THEN** Tony's lists open and the button reads "Collapse all"; pressed, it shuts them and reads "Expand all" again

### Requirement: Legends under the board

Under the board the page SHALL explain the sorting under "How we sort issues", with each quadrant's name and rule, and the weather under "Reading the weather", with each weather's name and meaning: Sunny, Partly cloudy, Rain, Storm, Fog and Away.

- **Scenario: Reading the weather**
  - **WHEN** the board loads
  - **THEN** "Reading the weather" lists "Storm" as "overloaded or overdue, time to rebalance" and "Away" as "on time off: out of the average, and their urgent work needs a taker"

### Requirement: A notice when there is no board to show

When there is no board, the page SHALL show a notice in its place: "No teams to show" when the viewer's Linear account can see no teams; otherwise "Couldn't load your team", saying Linear's hourly limit was reached and when to reload when the board was rate limited, or that Linear didn't answer.

- **Scenario: No teams**
  - **GIVEN** the viewer's Linear account can see no teams
  - **WHEN** the board loads
  - **THEN** it shows "No teams to show" and "Your Linear account can't see any teams yet. Join or create one in Linear, then come back."
- **Scenario: Rate limited with a reset time**
  - **GIVEN** the board couldn't load because Linear's rate limit is spent until 14:05 UTC
  - **WHEN** the page shows
  - **THEN** it reads "Couldn't load your team" and "We've asked Linear for too much in the last hour. Please reload after 14:05 UTC."
- **Scenario: Rate limited without a reset time**
  - **GIVEN** the board was rate limited and no reset time is known
  - **WHEN** the page shows
  - **THEN** it reads "We've asked Linear for too much in the last hour. Please reload in a few minutes."
- **Scenario: Linear didn't answer**
  - **GIVEN** the board couldn't load for any other reason
  - **WHEN** the page shows
  - **THEN** it reads "Couldn't load your team" and "Linear didn't answer just now. Please reload in a minute."

### Requirement: Redrawn from each change's answer

Every change made on the board (a card's move, a hand-over, a capacity, time off added or taken back, saved rules) SHALL redraw the whole board, the team header and sky included, from the team's board that the change answers with. When the answer is for another team (the issue changed team in Linear since the page loaded), or carries no board, the board SHALL stay as shown and say "That's saved, but the board can't show it yet. Reload the page to see it."

- **Scenario: A move clears the storm**
  - **GIVEN** the Avengers are in a storm
  - **WHEN** the PM moves AVG-1 to Schedule and the answer brings the team's board in sun, "Everyone's load is light"
  - **THEN** the sky turns to sun and the weather chip says "Everyone's load is light"
- **Scenario: Answer for another team**
  - **GIVEN** the board shows the Avengers
  - **WHEN** a move answers with the S.H.I.E.L.D. Ops board
  - **THEN** the Avengers' board stays as it was, and the alert says "That's saved, but the board can't show it yet. Reload the page to see it." <!-- verify: unlike other failures, this notice neither takes the keyboard nor clears the previous change's spoken status; is that intended? -->

### Requirement: A spoken status after each change

After a change succeeds and the board redraws, the board SHALL announce what changed in a status region screen readers read out: "Moved AVG-1 to Schedule.", "AVG-1 is back with the rules.", "AVG-2 is Bruce Banner's now.", "Handed AVG-2 to Bruce Banner and AVG-3 to Bruce Banner. The board is planned again from here.", "Tony Stark works half time now.", "Tony Stark is away Nov 16 – Nov 20.", "Tony Stark isn't away Nov 16 – Nov 20 any more." or "Rules saved. The board is sorted by them now."

- **Scenario: A card moved**
  - **WHEN** the PM moves AVG-1 to Schedule and it is saved
  - **THEN** the status reads "Moved AVG-1 to Schedule."
- **Scenario: Several hand-overs made**
  - **WHEN** today's moves of AVG-2 and AVG-3 to Bruce Banner are both made
  - **THEN** the status reads "Handed AVG-2 to Bruce Banner and AVG-3 to Bruce Banner. The board is planned again from here."

### Requirement: A failed change takes the keyboard

When a change fails, the board SHALL clear the status and show an alert above the people with what failed and Linear's reason, with a "Dismiss" button, and move the keyboard and the view to the alert, scrolled clear of the sticky header. A failed time-off addition shows the alert without taking the keyboard, since its form stays open for another try. Starting any change clears the alert.

- **Scenario: A card's move fails**
  - **WHEN** the PM moves AVG-1 to Schedule and Linear answers "Linear said no."
  - **THEN** the alert reads "Couldn't move AVG-1. Linear said no." and has the keyboard
- **Scenario: One of today's moves fails**
  - **GIVEN** today's moves hand AVG-2 and AVG-3 to Bruce Banner
  - **WHEN** the PM makes them and handing AVG-2 fails with "Linear said no."
  - **THEN** AVG-3 isn't handed, the board is read again and redrawn from it, and the alert reads "Couldn't hand AVG-2 to Bruce Banner, so the rest weren't made. Linear said no." with the keyboard on it
- **Scenario: Time off can't be added**
  - **WHEN** adding Tony Stark's time off fails with "Linear said no."
  - **THEN** the alert reads "Couldn't add Tony Stark's time off. Linear said no." and the keyboard stays in the time-off form

### Requirement: Keyboard back after the board redraws

When a move's answer redraws the board and the keyboard was left nowhere, the board SHALL give it back: after a card's move, to that card's move button in its new quadrant; after a hand-over, to the rebalance panel's heading. When the PM has moved on to another control, the keyboard stays there.

- **Scenario: Card lands in another quadrant**
  - **WHEN** the PM moves AVG-1 from Do to Schedule
  - **THEN** AVG-1 is drawn in Tony's Schedule list as placed by hand, and its "Move AVG-1" button there has the keyboard
- **Scenario: A hand-over's button is gone**
  - **WHEN** the PM hands AVG-2 to Bruce Banner from the rebalance panel and it is made
  - **THEN** the heading "Rebalancing Avengers" has the keyboard

### Requirement: Locked through a batch of moves

While a batch of moves (today's, or a week's) is being made, one after another, the rebalance panel SHALL stay locked until the whole batch has answered, even when a single hand-over made earlier answers mid-run; every issue whose move hasn't answered yet shows as pending.

- **Scenario: A single hand-over answers mid-batch**
  - **GIVEN** the PM handed AVG-4 to Bruce Banner and, before it answered, started making today's moves of AVG-2 and AVG-3
  - **WHEN** AVG-4's hand-over answers while today's are still being made
  - **THEN** AVG-4's suggestion goes, and the button still reads "Making today's moves…", disabled, until AVG-2 and AVG-3 have both answered

### Requirement: Live updates outside the demo

Outside the demo, the board SHALL listen for its team's updates while it is open and redraw from each one as from a change's answer, taking the day it was read on as today. The demo never listens, since its changes live in this browser.

- **Scenario: A change made elsewhere**
  - **GIVEN** the Avengers' board is open in a storm
  - **WHEN** an update arrives read on 2026-10-20 with the team in sun, "Everyone's load is light"
  - **THEN** the sky turns to sun and the weather chip says "Everyone's load is light"
- **Scenario: The demo doesn't listen**
  - **GIVEN** the board is showing the demo
  - **WHEN** it loads
  - **THEN** no update stream is opened

### Requirement: Rebalance panel docked on wide screens

While rebalancing, on a screen at least 1,080 pixels wide, the rebalance panel SHALL sit to the right of the people, level with their top, and stay in view below the sticky header as the board scrolls, scrolling on its own when its moves run longer than the window; on a narrower screen it sits above the people.

- **Scenario: Wide screen**
  - **GIVEN** a 1280 × 800 window
  - **WHEN** the PM opens Rebalance
  - **THEN** the panel's left edge is right of the people and its top is level with theirs
- **Scenario: Narrow screen**
  - **GIVEN** a 600 × 800 window
  - **WHEN** the panel is open
  - **THEN** it ends above the people's top
