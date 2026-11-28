# board/sign-in

## Purpose

Greet a signed-out visitor at `/` with what the app does, two ways in (sign in with Linear, or explore the demo), a sample Avengers forecast, and a plain explanation when sign-in failed or Linear can't be reached.

## Requirements

### Requirement: Signed-out visitors get the sign-in page

When nobody is signed in at `/`, the page SHALL show the heading "See the storm before it hits your team.", the lead "See who on your team is overloaded now, and who is about to be. We sort everyone's issues into Do, Schedule, Delegate and Drop, and turn them into a forecast.", and below the sign-in buttons the note "You'll see exactly the teams and issues you can see in Linear."

- **Scenario: Signed out at the root** <!-- accepted -->
  - **GIVEN** a browser with no session
  - **WHEN** it opens `/`
  - **THEN** the page shows the heading "See the storm before it hits your team." and the note "You'll see exactly the teams and issues you can see in Linear."
- **Scenario: Signed-in visitors never see it** <!-- accepted -->
  - **GIVEN** a browser signed in as Ada Lovelace
  - **WHEN** it opens `/?auth_error=access_denied`
  - **THEN** it gets Ada's board, with no sign-in page and no "Sign-in was cancelled." message

### Requirement: Two ways in

The sign-in page SHALL offer a "Sign in with Linear" link to `/auth/login` and an "Explore the demo" link to `/?demo=true`, stacked full-width below 480 px wide and side by side from 480 px.

- **Scenario: Sign in or try the demo** <!-- accepted -->
  - **WHEN** a signed-out visitor opens `/`
  - **THEN** the page has a link named "Sign in with Linear" to `/auth/login` and a link named "Explore the demo" to `/?demo=true`
- **Scenario: The arrow is not read out** <!-- accepted -->
  - **WHEN** a screen reader reaches the sign-in link
  - **THEN** it reads "Sign in with Linear", without the "→" shown after it
- **Scenario: Buttons stack on a phone** <!-- accepted -->
  - **GIVEN** a window 375 px wide
  - **WHEN** the sign-in page shows
  - **THEN** "Sign in with Linear" sits above "Explore the demo", each the full width of the column

### Requirement: Why sign-in failed

When `/` is opened with an `auth_error` query parameter, the sign-in page SHALL show an alert above the buttons: "Sign-in was cancelled." for `access_denied`, and "Signing in with Linear failed. Please try again." for any other value, keeping both ways in.

- **Scenario: Cancelled at Linear** <!-- accepted -->
  - **GIVEN** the visitor declined access on Linear's consent screen and was sent back to `/?auth_error=access_denied`
  - **WHEN** the page loads
  - **THEN** an alert reads "Sign-in was cancelled.", and "Sign in with Linear" and "Explore the demo" are still offered
- **Scenario: Any other failure** <!-- accepted -->
  - **WHEN** a signed-out visitor opens `/?auth_error=token_exchange_failed`
  - **THEN** an alert reads "Signing in with Linear failed. Please try again."
- **Scenario: No error, no alert**
  - **WHEN** a signed-out visitor opens `/` with no `auth_error`
  - **THEN** the page shows no alert

### Requirement: Linear can't be reached

When the page can't tell whether anyone is signed in, because the server failed, answered with an error status, or couldn't load the viewer, the page MUST show the alert "Couldn't reach Linear just now. Please reload in a minute." in place of the sign-in buttons and the note, rather than offering sign-in. Any `auth_error` message is not shown then. <!-- verify: when Linear is unreachable, should a pending auth_error message (e.g. "Sign-in was cancelled.") still be shown, or is hiding it right? -->

- **Scenario: Server answers 500**
  - **GIVEN** the server answers the page's board request with 500 Internal Server Error
  - **WHEN** the page loads
  - **THEN** an alert reads "Couldn't reach Linear just now. Please reload in a minute." and there is no link to `/auth/login` or `/?demo=true`
- **Scenario: Viewer failed to load**
  - **GIVEN** the server answers with no viewer and the error "Unexpected error." on the viewer
  - **WHEN** the page loads
  - **THEN** it shows the "Couldn't reach Linear" alert, not the sign-in buttons
- **Scenario: Unreachable hides the sign-in error**
  - **GIVEN** the server answers 502 Bad Gateway
  - **WHEN** a visitor opens `/?auth_error=access_denied`
  - **THEN** the page shows only the "Couldn't reach Linear" alert, not "Sign-in was cancelled."

### Requirement: A sample Avengers forecast

The sign-in page SHALL show a "Team forecast" card with a list named "Example forecast for the Avengers" of six people, each with a name, a one-line summary and four weather icons for Now, W2, W3 and W4, the Now icon larger and highlighted; beside the pitch from 960 px wide, below it when narrower.

- **Scenario: The six Avengers**
  - **WHEN** the sign-in page shows
  - **THEN** the list reads, in order: Tony Stark "11 urgent, 2 due today", Steve Rogers "2 urgent", Natasha Romanoff "4 urgent", Bruce Banner "6 urgent", Thor Odinson "7 with no due date", Clint Barton "1 urgent"
- **Scenario: Each row's four weeks**
  - **WHEN** the sign-in page shows
  - **THEN** Tony Stark's row shows storm, storm, rain, partly cloudy, and Thor Odinson's fog, fog, partly cloudy, sun
- **Scenario: Screen readers hear the weather, not the week headings** <!-- verify: the Now/W2/W3/W4 headings are hidden from screen readers, so a row reads as four weather names with no week attached; is that intended? -->
  - **WHEN** a screen reader reads Tony Stark's row
  - **THEN** it hears "Tony Stark", "11 urgent, 2 due today", then the images "Storm", "Storm", "Rain", "Partly cloudy", and not the "Now W2 W3 W4" headings
- **Scenario: Forecast beside the pitch on a wide screen**
  - **GIVEN** a window 1280 px wide
  - **WHEN** the sign-in page shows
  - **THEN** the "Team forecast" card sits to the right of the heading and buttons; at 375 px wide it sits below them

### Requirement: Links to the public pages

The sign-in page SHALL end with links to About (`/about`), Privacy (`/privacy`) and GitHub (`https://github.com/KarolNov/linear-weather`).

- **Scenario: Footer links**
  - **WHEN** a signed-out visitor opens `/`
  - **THEN** the page links "About" to `/about`, "Privacy" to `/privacy` and "GitHub" to `https://github.com/KarolNov/linear-weather`
