# board/info-pages

## Purpose

Two public pages for anyone deciding whether to let the app into their Linear workspace: `/about` says what the app does and is the OAuth app's homepage, and `/privacy` says what the app reads from Linear and what it keeps.

## Requirements

### Requirement: Public, static pages

The worker SHALL serve `/about` and `/privacy` with status 200 to anyone, signed in or not, without asking the server who is signed in, each with its own title and a meta description, and showing no signed-in user's details.

- **Scenario: About page is served without the server** <!-- accepted -->
  - **GIVEN** a browser with the cookie `lw_session=abc`
  - **WHEN** it requests `/about`
  - **THEN** the response is 200 with the title "About · Weather Forecast for Linear" and the meta description "See who on your Linear team is overloaded now and who is about to be, and hand work over before the storm.", the server is never asked, and no viewer's name appears
- **Scenario: Privacy page is served without the server** <!-- accepted -->
  - **GIVEN** a browser with the cookie `lw_session=abc`
  - **WHEN** it requests `/privacy`
  - **THEN** the response is 200 with the title "Privacy · Weather Forecast for Linear" and the meta description "What Weather Forecast for Linear reads from Linear, and what it keeps.", and the server is never asked
- **Scenario: Each page carries only its own content** <!-- accepted -->
  - **WHEN** `/about` and `/privacy` are requested
  - **THEN** `/about` contains "How it works" and not "Who else sees it", and `/privacy` contains "What the app keeps" and not "How it works"

### Requirement: No client script in production

In production the public pages MUST be complete as server-rendered HTML, loading no client script and embedding no hydration props, while the sign-in page still does.

- **Scenario: About ships without the client script** <!-- accepted -->
  - **GIVEN** a production build
  - **WHEN** `/about` is requested
  - **THEN** the page references no `/assets/client.js` and has no `app-props` script, while `/` (sign-in) still has its `app-props`

### Requirement: Shared header and footer

Both pages SHALL show a header with the logo linking home (`/`, labelled "Weather Forecast for Linear, home") and a "Pages" navigation of "About" and "Privacy" that marks the current page with `aria-current="page"`, and a footer linking "About" (`/about`), "Privacy" (`/privacy`) and "GitHub" (the project's repository).

- **Scenario: Navigation marks the current page** <!-- accepted -->
  - **WHEN** `/privacy` is requested
  - **THEN** the "Privacy" link in the "Pages" navigation has `aria-current="page"` and the "About" link has none
- **Scenario: Footer links the public pages and the repository** <!-- accepted -->
  - **WHEN** either page is requested
  - **THEN** its footer links "About" to `/about`, "Privacy" to `/privacy` and "GitHub" to `https://github.com/KarolNov/linear-weather`

### Requirement: About offers a way in, or the board to a browser with a session

Under its heading "A weather report for your team's workload." the about page SHALL offer "Sign in with Linear" (`/auth/login`) and "Explore the demo" (`/?demo=true`) to a browser without an `lw_session` cookie, and only "Open your board" (`/`) to a browser that has one, whether or not that session is still valid on the server.

- **Scenario: Signed-out visitor is offered sign-in and the demo** <!-- accepted -->
  - **GIVEN** a browser with no `lw_session` cookie
  - **WHEN** it opens `/about`
  - **THEN** the page links "Sign in with Linear" to `/auth/login` and "Explore the demo" to `/?demo=true`, and doesn't say "Open your board"
- **Scenario: Browser with a session is offered the board**
  - **GIVEN** a browser with the cookie `lw_session=abc`
  - **WHEN** it opens `/about`
  - **THEN** the page links "Open your board" to `/` and has no link to `/auth/login`

### Requirement: About explains how it works

The about page's "How it works" section SHALL describe four features, each with a weather icon: "Every issue in a quadrant" (the Do, Schedule, Delegate and Drop matrix, important from Medium priority up and urgent when due within 14 days or overdue, rules each team can change, issues a PM can place by hand), "Weather now" (urgent work against a fair share scaled by how much of a week someone works; sun for a light load, storm for far more than their share; time off shows as away and still counts), "A forecast for the weeks ahead" (due dates turn work urgent, each change with its reason, undated work as fog) and "Rebalance" (suggested hand-overs, one click reassigns in Linear).

- **Scenario: Four features in order**
  - **WHEN** `/about` is opened
  - **THEN** "How it works" lists "Every issue in a quadrant", "Weather now", "A forecast for the weeks ahead" and "Rebalance", in that order
- **Scenario: Default sorting rules are stated**
  - **WHEN** a visitor reads "Every issue in a quadrant"
  - **THEN** it says an issue is important from Medium priority up and urgent when due within 14 days or overdue, and that each team can change those rules

### Requirement: About states what the app asks Linear for

The about page's "What it asks Linear for" section SHALL say the app sees exactly what the signed-in user can see in Linear, reads teams, members and open issues, and writes only to reassign an issue when the user clicks "Hand over" or "Make all of today's moves", changing nothing else; and that Linear tells the app when issues change so open boards update live, with a link "privacy page" to `/privacy`.

- **Scenario: Read and write scopes are spelled out**
  - **WHEN** a visitor reads "What it asks Linear for"
  - **THEN** it lists "Read" (teams, members, open issues) and "Write" (only reassigning an issue on "Hand over" or "Make all of today's moves")
- **Scenario: About links the privacy page from its text**
  - **WHEN** `/about` is opened
  - **THEN** the text contains a link "privacy page" to `/privacy`

### Requirement: About says who makes it

The about page's "Who makes it" section SHALL say the app is a free side project by one developer, built in the open, not made or endorsed by Linear, and send questions, bugs and ideas to the repository's GitHub issues.

- **Scenario: Questions go to GitHub issues**
  - **WHEN** a visitor reads "Who makes it"
  - **THEN** it says the app isn't made or endorsed by Linear and links "GitHub issues" to `https://github.com/KarolNov/linear-weather/issues`

### Requirement: Privacy states what is read and what is kept

The privacy page SHALL open with "Your issues stay in Linear." and a "Last updated" date (today "20 November 2026"), then state: what the app reads from Linear (the user's name, avatar and workspace name; teams and members with each member's Linear status and timezone; the viewed team's open issues with their titles, assignees, priorities, estimates, due dates, states, cycles and blocking relations), read on each open or refresh and not stored; and what it keeps, which is only the sign-in and the board's settings. <!-- verify: The "Last updated" date is set by hand; should a change to what the app reads or keeps be required to update it? -->

- **Scenario: Issue content is read, not stored**
  - **WHEN** a visitor reads "What the app reads from Linear"
  - **THEN** it lists the issue fields read and says they are read each time the board is opened or refreshed and not stored
- **Scenario: Sign-in is kept server-side for 30 days**
  - **WHEN** a visitor reads "What the app keeps"
  - **THEN** "Your sign-in." says the Linear tokens stay on the server and never reach the browser, which holds only a random session cookie, and that they are deleted 30 days after sign-in or last renewal, or at once on sign-out, which also revokes them with Linear
- **Scenario: Board settings hold ids, not content**
  - **WHEN** a visitor reads "What the app keeps"
  - **THEN** "The board's settings" lists each team's sorting rules (including which status texts such as "On vacation" count as away), hand-placed issues, how much of a week each person works and their time off, stored against Linear's ids with no names, titles or other issue content, and visible to anyone on the team
- **Scenario: Change notifications are passed on, not kept**
  - **WHEN** a visitor reads "What the app keeps"
  - **THEN** it says that when Linear reports an issue changed, the app passes on only that something changed so open boards reload, and keeps nothing from those messages

### Requirement: Privacy lists cookies, sharing and removal

The privacy page SHALL list its three cookies (`lw_session` keeps you signed in, `lw_oauth` lasts only while signing in to check Linear's answer, `lw_demo` remembers demo changes in the browser only) and state "No analytics, no ads, no tracking."; under "Who else sees it" say nobody, the app doesn't sell or share data, and its host keeps request logs for a few days; and under "Removing your data" say to sign out or revoke the app in Linear's settings to delete tokens, and to open a GitHub issue to have a team's board settings deleted.

- **Scenario: Three cookies, no tracking**
  - **WHEN** a visitor reads "Cookies"
  - **THEN** it names `lw_session`, `lw_oauth` and `lw_demo` with their purposes and says "No analytics, no ads, no tracking."
- **Scenario: Board settings are removed on request**
  - **WHEN** a visitor reads "Removing your data"
  - **THEN** it says signing out or revoking the app in Linear deletes the tokens, and links "GitHub" for asking to delete a team's board settings <!-- verify: Removing a team's settings is a manual request via a GitHub issue; is that the intended promise, or should the app offer a way to do it? -->
- **Scenario: Privacy offers no sign-in**
  - **GIVEN** a browser with or without an `lw_session` cookie
  - **WHEN** it opens `/privacy`
  - **THEN** the page shows neither "Sign in with Linear" nor "Open your board"; the way back is the logo and the navigation
