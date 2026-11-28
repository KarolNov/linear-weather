# weather/capacity

## Purpose

How much of a full-time week someone works. A capacity sent by a client is checked (above 0, at most full time, a whole percent) and named in words ("half time", "60% time"), and the person's fair share scales with it.

## Requirements

### Requirement: Full time unless set

A person SHALL work full time (a capacity of 1) until a capacity is set for them, and their capacity MUST be the same on every team they are on.

- **Scenario: Nobody set means full time** <!-- accepted -->
  - **GIVEN** no capacity was ever set for a person
  - **WHEN** their capacity is read
  - **THEN** it is 1, and the board shows "Full time" next to their open issue count
- **Scenario: One capacity across teams**
  - **GIVEN** a person is on two teams
  - **WHEN** their capacity is set to 0.6 on one team's board
  - **THEN** both teams read 0.6 for them, and both teams' weather follows <!-- verify: should capacity stay workspace-wide per person, or become per team? -->

### Requirement: Accepted capacities

A capacity from a client SHALL be rounded to the hundredth (a whole percent) and accepted only when the rounded value is above 0 and at most 1; anything else MUST be turned away with "Capacity is a share of full time: more than 0, up to 1." and nothing saved.

- **Scenario: Rounded to a whole percent**
  - **WHEN** a capacity of 1/3 is set
  - **THEN** 0.33 is saved and read back, while 0.01 and 1 are saved as given
- **Scenario: Rounding can land on full time**
  - **WHEN** a capacity of 0.999 is set
  - **THEN** it is saved as 1, full time <!-- verify: a value just over 1, such as 1.004, also rounds to 1 and is accepted; is that fine? -->
- **Scenario: Out of range or rounds to nothing**
  - **WHEN** a capacity of 0, -0.5, 1.2, 0.004 (rounds to 0), not-a-number or infinity is set
  - **THEN** it is turned away with "Capacity is a share of full time: more than 0, up to 1.", and the person's capacity is unchanged

### Requirement: Capacity in words

A capacity SHALL be named "full time" at 1, "half time" at 0.5, and otherwise "\<percent>% time" with the percent rounded to a whole number; the board capitalizes the first word when it stands alone ("Full time", "Half time", "80% time"), and fair-share wording elsewhere uses the lower-case form ("at half time", "at 60% time").

- **Scenario: Named capacities**
  - **WHEN** capacities 1, 0.5, 0.6 and 0.33 are named
  - **THEN** they read "full time", "half time", "60% time" and "33% time"

### Requirement: Setting capacity on the board

The board SHALL let a PM pick a person's capacity from "Full time", "80% time", "60% time", "Half time", "40% time" and "20% time" (plus the person's current capacity when it is none of these, in order from most to least), and on success MUST say "\<name> works \<capacity> now." with every weather, forecast and rebalance on the board following the new fair share.

- **Scenario: Picking half time**
  - **GIVEN** Tony works full time
  - **WHEN** a PM picks "Half time" for him on the board
  - **THEN** the board says "Tony works half time now.", and Tony's fair share is half the team average
- **Scenario: An unusual saved capacity is offered too**
  - **GIVEN** a person's saved capacity is 0.33
  - **WHEN** the board shows their capacity choices
  - **THEN** "33% time" appears among the six usual choices, between "40% time" and "20% time", and is the one selected
- **Scenario: Turned-away capacity on the board**
  - **WHEN** setting Tony's capacity is turned away
  - **THEN** the board shows "Couldn't change Tony's capacity. Capacity is a share of full time: more than 0, up to 1.", and his choice goes back to his saved capacity
