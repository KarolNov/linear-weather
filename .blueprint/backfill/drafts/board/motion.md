# board/motion

## Purpose

Move the pages so they feel alive without getting in the way: pieces rise and fade in as they arrive, slowly on the rarely seen public pages and quickly on the board opened many times a day, and a list that changes settles into its new shape so what moved is what moves.

## Requirements

### Requirement: Entrances rise and fade, or only fade with reduced motion

Every entrance SHALL fade in from transparent while rising a short distance into place, and with reduced motion requested it MUST only fade, with no movement.

- **Scenario: A piece rises as it fades in**
  - **GIVEN** a visitor with no reduced-motion preference
  - **WHEN** a piece of a page makes its entrance
  - **THEN** it starts transparent and a little below its place, and ends opaque where it rests
- **Scenario: Reduced motion only fades**
  - **GIVEN** a visitor whose system asks for reduced motion
  - **WHEN** the same piece makes its entrance
  - **THEN** it fades in where it rests, without rising or sliding

### Requirement: Public pages arrive slowly, piece by piece

The sign-in page, /about and /privacy SHALL bring their pieces in one after another, 150 ms apart, each rising 16px over 800 ms. <!-- verify: /about and /privacy share the sign-in page's slow, showy entrance; should they stay that slow? -->

- **Scenario: The sign-in page builds up in order**
  - **WHEN** a visitor opens the sign-in page
  - **THEN** the header starts at once, the title at 150 ms, the lead text at 300 ms, the sign-in action at 450 ms and the preview at 600 ms
- **Scenario: The preview's rows follow one another**
  - **WHEN** the sign-in page's preview arrives
  - **THEN** its first row starts at 750 ms and each next row 100 ms after the one before
- **Scenario: An info page arrives in two steps**
  - **WHEN** a visitor opens /about or /privacy
  - **THEN** the header starts at once and the page's main text 150 ms later

### Requirement: The board arrives quickly

The board SHALL make its entrance in 320 ms with a 10px rise: the header at once, each person's card 80 ms in plus 50 ms per card before it, counting no more than 8 cards, and the legends after the last staggered card.

- **Scenario: People cards ripple in**
  - **WHEN** a board with 12 people opens
  - **THEN** the first card starts at 80 ms, the second at 130 ms, and the ninth through twelfth all at 480 ms
- **Scenario: Legends come last**
  - **WHEN** the board opens
  - **THEN** the legends start at 530 ms, after every person's card has started

### Requirement: What the PM opens appears in a blink

Something the PM opens SHALL appear with barely any motion: a person's issue list and the rules panel rise 6px over 220 ms, with issue cards 20 ms apart counting no more than 6; the rebalance panel takes 240 ms and, docked at the side of a board at least 1080px wide, slides in from the side instead of rising; a menu drops open from its trigger in 160 ms.

- **Scenario: Issue cards stagger briefly**
  - **WHEN** the PM opens a person's issue list of 10 cards
  - **THEN** the first card starts at once, the second at 20 ms, and the seventh through tenth all at 120 ms
- **Scenario: A docked panel slides in from the side**
  - **GIVEN** a window 1080px wide or wider, with no reduced-motion preference
  - **WHEN** the PM opens the rebalance panel
  - **THEN** it slides 16px in from the right as it fades in, rather than rising
- **Scenario: A stacked panel rises**
  - **GIVEN** a window narrower than 1080px
  - **WHEN** the PM opens the rebalance panel
  - **THEN** it rises 6px as it fades in
- **Scenario: A menu drops open**
  - **WHEN** the PM opens the team picker or an issue card's menu
  - **THEN** it drops from just above into place while fading in, over 160 ms

### Requirement: A changed value settles into place

When a person's weather or a quadrant's count changes after the card first drew, that value SHALL replay a short settle over 260 ms, dropping in slightly from above as it grows to full size and opacity, and values that did not change MUST stay still.

- **Scenario: A move settles the count it changed**
  - **GIVEN** a board drawn with Tony's Do count at 3 and Schedule at 2
  - **WHEN** an issue moves from Do to Schedule
  - **THEN** the Do and Schedule counts settle into their new values, and every other count on the board stays still
- **Scenario: The first draw does not settle anything**
  - **WHEN** the board first draws
  - **THEN** no weather icon or count plays the settle
- **Scenario: Changed weather settles its icon**
  - **GIVEN** Tony's card shows sunny weather
  - **WHEN** a change turns his weather to rain
  - **THEN** the new rain icon settles into place

### Requirement: An open list settles into its new shape

While a person's issue list is open, a change to what it shows SHALL settle over 240 ms instead of jumping: its height eases from old to new, issues, quadrant headings and "Show more" buttons that stay glide to where they now sit, and issues that left fade out where they were over 180 ms, hidden from screen readers and not interactive while they fade. Picking a single quadrant only eases the height. With reduced motion the list MUST change at once.

- **Scenario: Issues leaving and moving settle the list**
  - **GIVEN** Tony's open list shows AVG-1 to AVG-4 in Do and AVG-5 and AVG-6 in Schedule
  - **WHEN** AVG-2 is handed over and AVG-5 is placed in Do
  - **THEN** the list starts at its old height and eases to the shorter one, AVG-2 fades out where it was, and AVG-5 and AVG-6 glide to their new places
- **Scenario: Showing more glides what is below**
  - **GIVEN** Tony's open list shows 6 of his 10 Do issues above his Schedule issues
  - **WHEN** the PM presses "Show 4 more"
  - **THEN** the button, the Schedule heading and the Schedule issues glide down to make room
- **Scenario: A settle interrupted starts from where things are**
  - **GIVEN** a list midway through settling
  - **WHEN** another change arrives
  - **THEN** the new settle starts from where the items and height are now, not from where the first one began
- **Scenario: Picking a quadrant only eases the height**
  - **WHEN** the PM picks the Do quadrant to see it on its own
  - **THEN** the list's height eases to fit, and no issue glides or fades out
- **Scenario: Reduced motion changes the list at once**
  - **GIVEN** a visitor whose system asks for reduced motion
  - **WHEN** Tony's open list loses AVG-2 and AVG-3
  - **THEN** the list takes its new height at once, with nothing fading out and nothing gliding
