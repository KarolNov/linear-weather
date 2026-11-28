# board/team-picker

## Purpose

Let the PM switch the board to another of their teams from a menu whose entries are plain `/?team=` links, so a team's board can be shared or bookmarked, and close that menu the way a menu should: by clicking outside it, tabbing out of it or pressing Escape.

## Requirements

### Requirement: Trigger names the current team

The picker's trigger SHALL show the selected team's key and name, and SHALL be announced to assistive technology as "Team: <name>. Switch team", with the key itself hidden from it.

- **Scenario: Trigger for the selected team** <!-- accepted -->
  - **GIVEN** the selected team is "Avengers" with the key "AVG"
  - **WHEN** the board renders the picker
  - **THEN** the trigger shows "AVG" and "Avengers", and its accessible name is "Team: Avengers. Switch team"

### Requirement: Menu lists every team

When open, the picker SHALL show a navigation landmark named "Teams" headed "Switch team" that lists each of the viewer's teams, in the order given, by key and name, with the selected team marked as the current page and shown with a check mark.

- **Scenario: Two teams, one current** <!-- accepted -->
  - **GIVEN** the viewer's teams are "Avengers" (AVG) and "S.H.I.E.L.D. Ops" (OPS), and "Avengers" is selected
  - **WHEN** the PM opens the picker
  - **THEN** a "Teams" navigation lists "Avengers" then "S.H.I.E.L.D. Ops" under "Switch team", and only the "Avengers" entry has `aria-current="page"` and a check mark

### Requirement: Each team is a shareable link

Each entry SHALL be a link to `/?team=<team key>`, so choosing a team is an ordinary navigation that can be opened in a new tab, copied or bookmarked; no other query parameter of the current page is carried over except the demo flag.

- **Scenario: Link to another team** <!-- amended -->
  - **GIVEN** the PM is not in the demo and the team "S.H.I.E.L.D. Ops" has the key `ops`
  - **WHEN** the menu is open
  - **THEN** its entry links to `/?team=ops`
- **Scenario: The current team links to itself** <!-- amended -->
  - **GIVEN** "Avengers" (key "avg") is selected
  - **THEN** its entry still links to `/?team=avg`, and following it reloads the same board

### Requirement: Links keep the demo

While the board is showing the demo, every team link SHALL carry `demo=true` ahead of the team, so picking a team stays in the demo.

- **Scenario: Switching team inside the demo** <!-- amended -->
  - **GIVEN** the board is in the demo and a team has the key "ops"
  - **WHEN** the menu is open
  - **THEN** that team's entry links to `/?demo=true&team=ops`

### Requirement: Opens before the page is interactive

The menu SHALL open and close on activating its trigger (click, Enter or Space) even before the page's scripts have loaded, and a menu opened then SHALL stay open, with its open state reflected and its dismissal behaviour working, once they have.

- **Scenario: Opened before scripts load** <!-- accepted -->
  - **GIVEN** the board's HTML has arrived but its scripts have not run
  - **WHEN** the PM clicks the trigger
  - **THEN** the team list appears and its links work
- **Scenario: Scripts catch up with an open menu** <!-- accepted -->
  - **GIVEN** the PM opened the menu before the scripts loaded
  - **WHEN** they load
  - **THEN** the menu stays open, its chevron turns to the open position, and a click outside or Escape closes it
- **Scenario: Trigger toggles it shut** <!-- accepted -->
  - **GIVEN** the menu is open
  - **WHEN** the PM activates the trigger again
  - **THEN** the menu closes

### Requirement: Click outside closes it

While open, a pointer press anywhere outside the picker MUST close the menu, and a press inside it (on its heading, a team or the trigger's own toggle) MUST NOT close it by itself.

- **Scenario: Click elsewhere on the page** <!-- accepted -->
  - **GIVEN** the menu is open
  - **WHEN** the PM clicks the text "Somewhere else on the page"
  - **THEN** the menu closes
- **Scenario: Click on the menu's heading** <!-- accepted -->
  - **GIVEN** the menu is open
  - **WHEN** the PM clicks "Switch team"
  - **THEN** the menu stays open

### Requirement: Tabbing out closes it

While open, moving keyboard focus from inside the picker to anything outside it MUST close the menu, so only one menu on the board is ever open; moving focus between the trigger and the team links MUST NOT.

- **Scenario: Tab past the last team** <!-- accepted -->
  - **GIVEN** the menu is open with two teams and focus on its trigger, and a "Something else" button follows the picker
  - **WHEN** the PM presses Tab three times
  - **THEN** focus moves through both team links to "Something else", and the menu is closed

### Requirement: Escape closes it and returns focus

While open, pressing Escape MUST close the menu and move keyboard focus to its trigger, so the keyboard is not left on a link that just disappeared.

- **Scenario: Escape from the open menu** <!-- accepted -->
  - **GIVEN** the menu is open
  - **WHEN** the PM presses Escape
  - **THEN** the menu closes and focus is on the trigger "Team: Avengers. Switch team"
- **Scenario: Escape with the menu closed** <!-- accepted -->
  - **GIVEN** the menu is closed and focus is elsewhere on the board
  - **WHEN** the PM presses Escape
  - **THEN** the picker does nothing and focus stays where it was
