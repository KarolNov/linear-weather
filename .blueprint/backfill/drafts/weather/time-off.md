# weather/time-off

## Purpose

Days someone is away: ranges added and removed on the board (up to 8, each at most 366 days), and a Linear status the team lists as away, read as time off until it clears. Someone away a whole period has no share of its urgent load; away part of a forecast week, a smaller one.

## Requirements

### Requirement: Adding time off checks its dates

Time off added on the board MUST be two real calendar dates, first and last day included, that end no earlier than they start, end no earlier than today, and cover at most 366 days; otherwise nothing is saved and the person adding it is told why.

- **Scenario: A week ahead is accepted**
  - **GIVEN** today is Sun Oct 18 2026
  - **WHEN** time off from Oct 19 to Oct 23 is added
  - **THEN** it is saved as Oct 19 to Oct 23
- **Scenario: Time off that started already but ends today is accepted**
  - **GIVEN** today is Oct 18 2026
  - **WHEN** time off from Oct 10 to Oct 18 is added
  - **THEN** it is saved, though the board's date picker only offers start days from today on <!-- verify: should the server also refuse a start before today, as the board's picker does? -->
- **Scenario: Each bad range has its own message**
  - **GIVEN** today is Oct 18 2026
  - **WHEN** time off is added from Feb 30 to Mar 2, from Oct 23 to Oct 19, from Oct 1 to Oct 17, or from Oct 19 2026 to Oct 20 2027
  - **THEN** nothing is saved and the message is "Time off needs real dates, as YYYY-MM-DD.", "Time off can't end before it starts.", "That time off is already over." and "One stretch of time off covers at most 366 days." respectively
- **Scenario: The demo keeps a month at most**
  - **GIVEN** the board is the demo, which keeps stretches of at most 31 days
  - **WHEN** time off from Oct 19 to Nov 19 is added (32 days)
  - **THEN** nothing is saved and the message is "One stretch of time off covers at most 31 days.", while Oct 19 to Nov 18 is saved

### Requirement: At most 8 stretches coming up

A person MUST have at most 8 stretches of board time off that aren't over by today; adding a ninth SHALL save nothing, and the board SHALL disable "Add time off" while they have 8.

- **Scenario: A ninth stretch is turned away**
  - **GIVEN** Natasha Romanoff has 8 stretches of time off not over yet
  - **WHEN** another is added for her
  - **THEN** nothing is saved and the message is "Natasha Romanoff has 8 stretches of time off coming up already; remove one first.", and the board's "Add time off" is disabled with the hint "8 stretches is the most; take one back first"

### Requirement: Listing and taking back time off

The board SHALL list a person's board time off that isn't over yet, soonest first, each as "Away \<day>" or "Away \<first> – \<last>", the same on every team they're on, and SHALL let each be taken back on its own.

- **Scenario: Past stretches drop off the list**
  - **GIVEN** today is Oct 18 2026 and someone has time off Nov 2–6, Oct 1–17 and Oct 16–20
  - **WHEN** the board lists their time off
  - **THEN** it shows "Away Oct 16 – Oct 20" then "Away Nov 2 – Nov 6"
- **Scenario: Taking back time off that's already gone**
  - **GIVEN** a stretch of Natasha Romanoff's time off was removed in another tab
  - **WHEN** it is taken back again
  - **THEN** nothing changes and the message is "Natasha Romanoff has no such time off; it may be gone already."

### Requirement: Away today until the time off ends

Someone off today SHALL be away until the last day of the time off today falls in, where stretches that meet, overlap or have only a weekend between them count as one, and a weekend between two stretches counts as away.

- **Scenario: Joined stretches run on**
  - **GIVEN** time off Oct 19–23, Oct 26–28, Oct 27–29, Oct 30 and Nov 3–4 2026
  - **WHEN** their staffing on Tue Oct 20 is read
  - **THEN** they are away until Oct 30, since Mon Nov 2 is a working day back
- **Scenario: A weekend between two stretches is away**
  - **GIVEN** time off Oct 12–16 and Oct 19–23 2026
  - **WHEN** their staffing on Sat Oct 17 is read
  - **THEN** they are away until Oct 23
- **Scenario: A weekend after or before time off is not away**
  - **GIVEN** time off only Oct 12–16, or only Oct 19–23 2026
  - **WHEN** their staffing on Sat Oct 17 is read
  - **THEN** they are not away, at their usual capacity

### Requirement: A forecast week counts the working days missed

For a forecast week, someone off some but not all of its working days SHALL have their capacity times the working days present out of 5, to the hundredth and never below 0.01; someone off all of them SHALL be away; weekend days off SHALL not count.

- **Scenario: Two days off of five**
  - **GIVEN** time off Oct 17–20 2026 and the week Oct 18–24
  - **WHEN** the week's staffing is read
  - **THEN** a full-timer is at 0.6 with 2 days off, and a half-timer at 0.3 with 2 days off, Sat Oct 17 not counting
- **Scenario: Every working day off is away**
  - **GIVEN** time off Oct 19–23 and Oct 26–27 2026
  - **WHEN** staffing for the week Oct 18–24 is read
  - **THEN** they are away until Oct 27, with their capacity unchanged, so they have no share of the week's urgent load
- **Scenario: One day present never rounds to nothing**
  - **GIVEN** someone at 0.02 is off Oct 19–22 2026
  - **WHEN** staffing for the week Oct 18–24 is read
  - **THEN** they are at 0.01 with 4 days off

### Requirement: Matching a Linear status to the team's away statuses

A person's Linear status SHALL count as away when, ignoring case, one of the team's away statuses appears in its label as whole words, or the status's emoji is the entry or one of the emojis the entry lists; Linear shortcodes for common away emojis SHALL match their emoji, and variation selectors SHALL be ignored.

- **Scenario: Emoji or label words match**
  - **GIVEN** a status "🌴 On vacation"
  - **WHEN** the team lists "🌴", "VACATION" or "on vacation"
  - **THEN** the status is away, but not for "vac", "sick" or an entry of only spaces
- **Scenario: Words only match whole**
  - **WHEN** the team lists "off" or "ill"
  - **THEN** "Off today" is away, "Office hours" and "Still on it" are not, and "(sick)" matches "Out (sick)"
- **Scenario: One entry lists several emojis**
  - **GIVEN** the team lists "🌴🏖️✈️", "🌴 🏖️ ✈️" or "🌴, 🏖️, ✈️"
  - **WHEN** a status's emoji is 🏖️ or ✈️
  - **THEN** it is away, and with 🤒 it is not
- **Scenario: Shortcodes and variation selectors**
  - **WHEN** a status's emoji is ":palm_tree:" and the team lists "🌴", or the status is 🏖️ and the team lists ":beach_with_umbrella:" or "🏖"
  - **THEN** the status is away
- **Scenario: Emoji next to words is read as words**
  - **GIVEN** the team lists "🌴 vacation"
  - **WHEN** a status is "🌴 Out"
  - **THEN** it is not away, since the entry is looked for in the label only <!-- verify: should an entry mixing an emoji and words also match on the emoji? -->

### Requirement: An away status is time off until it clears

A matching away status SHALL count as time off from today through the last day before it clears, in the person's time zone (UTC when it's missing or unknown), and with no clear date through 6 days after today; a status that cleared before today SHALL count for nothing. It SHALL not be listed with the time off added on the board.

- **Scenario: Clears in their time zone**
  - **GIVEN** today is Wed Nov 18 2026 and a status "🌴 On vacation" clears at Nov 20 23:30 UTC
  - **WHEN** the person's time zone is Europe/Zagreb, or America/New_York
  - **THEN** they are away through Nov 21, or through Nov 20; one that clears at midnight starting Nov 21 in their zone ends Nov 20
- **Scenario: No end date covers this week only**
  - **GIVEN** today is Nov 18 2026 and a listed status has no clear date
  - **WHEN** the forecast reads their staffing
  - **THEN** they are away Nov 18–24, described "Away until Nov 24 (Linear status 🌴 On vacation; status has no end date)", and at full capacity the week Nov 25 – Dec 1 <!-- verify: since this restarts from today every day, a status with no end date keeps someone away for as long as it's set; is that intended? -->
- **Scenario: Unlisted or cleared statuses count for nothing**
  - **GIVEN** today is Nov 18 2026
  - **WHEN** the status isn't on the team's list, or cleared on Nov 17
  - **THEN** it adds no time off

### Requirement: Teams list their away statuses

A team's rules SHALL hold at most 10 away statuses of at most 40 characters each, trimmed, with blanks and repeats (ignoring case) dropped, empty until the team adds some, and kept as they were when a rules change leaves them out.

- **Scenario: Tidied on save**
  - **WHEN** a team saves away statuses " vacation " and "VACATION"
  - **THEN** its rules list just "vacation"; a team that never saved any lists none
- **Scenario: Too many or too long**
  - **WHEN** a team saves 11 away statuses, or one of 41 characters
  - **THEN** nothing is saved and the problem on away statuses is "List at most 10 away statuses." or "An away status is at most 40 characters."

### Requirement: Describing away and reduced staffing

Someone away SHALL be described "Away until \<Mon D>", followed in parentheses by what says so, joined with "and" and board time off first, whenever anything besides board time off does; reduced staffing SHALL read " at \<capacity> (\<n> day(s) off)", naming the source after a colon the same way, and nothing at full time.

- **Scenario: Status named as the reason**
  - **GIVEN** today is Nov 18 2026 and a status "🌴 On vacation" runs through Nov 21
  - **WHEN** their away is described
  - **THEN** it reads "Away until Nov 21 (Linear status 🌴 On vacation)"
- **Scenario: Status and board time off run together**
  - **GIVEN** that status through Sat Nov 21 and board time off Nov 23–27
  - **WHEN** their away is described on Nov 18, and again on Nov 24
  - **THEN** it reads "Away until Nov 27 (time off and Linear status 🌴 On vacation)", and later "Away until Nov 27"
- **Scenario: Staffing wording**
  - **WHEN** staffing is described
  - **THEN** full time reads "", half time " at half time", 0.6 with 2 days off " at 60% time (2 days off)", 0.8 with 1 day off " at 80% time (1 day off)", and 0.6 with 2 days off from a status " at 60% time (2 days off: Linear status 🌴 On vacation)"
