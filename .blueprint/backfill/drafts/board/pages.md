# board/pages

## Purpose

Serve the web app's routes: pass sign-in, GraphQL and Linear's webhooks through to the server, server-render `/` as the sign-in page, the board or "Linear unavailable" from one query to the server and hand the page to the browser to take over from what it embedded, serve `/about` and `/privacy` as static pages, and 404 anything else, with the browser chrome already in the page's sky colour.

## Requirements

### Requirement: Server routes passed through unchanged

The web app SHALL pass every request under `/auth/`, every request to `/graphql`, and POST requests to `/webhooks/linear` to the server unchanged, and answer with the server's response as it is.

- **Scenario: Sign-in goes to the server**
  - **WHEN** a browser requests `/auth/login`, `/auth/callback?code=x` or `/graphql`
  - **THEN** the server receives the request at that same path and query, and the browser gets the server's answer, body unchanged
- **Scenario: Linear's webhook goes to the server**
  - **WHEN** Linear POSTs to `/webhooks/linear`
  - **THEN** the server receives the request and checks it; the web app does not

### Requirement: Only known pages answer

The web app SHALL answer only `/`, `/about` and `/privacy` itself, and MUST answer any other path with 404 without asking the server anything.

- **Scenario: Unknown path 404s**
  - **WHEN** a browser requests `/favicon.ico`
  - **THEN** it gets 404 and no request reaches the server
- **Scenario: Webhook path only takes POST**
  - **WHEN** a browser sends a GET to `/webhooks/linear`
  - **THEN** it gets 404 and no request reaches the server

### Requirement: One query per board page

To render `/` the web app SHALL send the server exactly one GraphQL POST to `/graphql`, asking for the viewer and their board together as the board's trusted document id (not the query text), with the browser's cookie header forwarded, the `team` query parameter as the team to show (none when absent), and `?demo=true` added only when the page was asked for with `demo=true`.

- **Scenario: Asks once with the browser's cookie**
  - **GIVEN** a browser holding the cookie `lw_session=abc`
  - **WHEN** it opens `/`
  - **THEN** exactly one request reaches the server, a POST to `/graphql` carrying the cookie `lw_session=abc`, the board query's document id and the team variable null
- **Scenario: Picked team and demo passed on**
  - **WHEN** a browser opens `/?demo=true&team=t-ops`
  - **THEN** the request to the server goes to `/graphql?demo=true` with the team variable `t-ops`
- **Scenario: No demo unless asked**
  - **WHEN** a browser opens `/` without `demo=true`
  - **THEN** the request to the server has no query string

### Requirement: Signed in, signed out or unavailable

From the server's answer the web app SHALL render `/` as the board when a viewer came back, as the sign-in page when no viewer came back or Linear rejected the session partway, and as the sign-in page saying "Couldn't reach Linear just now" when it can't tell who is signed in.

- **Scenario: Signed-in viewer gets the board**
  - **GIVEN** the server answers with the viewer Ada Lovelace and her board
  - **WHEN** the page renders
  - **THEN** it shows the board with "Ada Lovelace" and a sign-out form posting to `/auth/logout`
- **Scenario: No viewer gets sign-in**
  - **GIVEN** the server answers with no viewer
  - **WHEN** the page renders
  - **THEN** it is the sign-in page with "See the storm before it hits your team." and links to `/auth/login` and `/?demo=true`
- **Scenario: Session rejected partway gets sign-in**
  - **GIVEN** the server answers with no viewer and the error "Linear rejected the session; sign in again" on the teams, or with any error coded UNAUTHENTICATED
  - **WHEN** the page renders
  - **THEN** it is the sign-in page with its link to `/auth/login`, not a board saying Linear didn't answer
- **Scenario: Server failure is not signed out**
  - **GIVEN** the server answers HTTP 500 or 502, or with an error on the viewer, or with no data
  - **WHEN** the page renders
  - **THEN** it says "Couldn't reach Linear just now. Please reload in a minute." and offers no link to `/auth/login`
- **Scenario: Cancelled sign-in explained**
  - **GIVEN** a signed-out browser
  - **WHEN** it opens `/?auth_error=access_denied`
  - **THEN** the sign-in page says "Sign-in was cancelled."

### Requirement: Board errors keep the viewer

When the viewer loaded but the board did not, the web app SHALL still render the board page for that viewer, with the board marked rate limited (carrying Linear's reset time) when an error was coded RATE_LIMITED, and otherwise marked unavailable.

- **Scenario: Rate limit spent**
  - **GIVEN** the server answers with the viewer and an error coded RATE_LIMITED resetting at 16:30 UTC
  - **WHEN** the page renders
  - **THEN** it says "Couldn't load your team" and to try after 16:30 UTC
- **Scenario: Board failed for another reason**
  - **GIVEN** the server answers with the viewer Nick Fury and the error "Unexpected error." on the team
  - **WHEN** the page renders
  - **THEN** it still names Nick Fury and says "Linear didn't answer just now"

### Requirement: Board page taken over in the browser

The board and sign-in pages SHALL arrive fully rendered as HTML and carry the same data they were rendered from in an embedded `app-props` script, with every `<` escaped so a value can't close the script early, which the browser's script takes over from without re-asking the server.

- **Scenario: Hostile name can't break out**
  - **GIVEN** a viewer named `</script><script>alert(1)</script>`
  - **WHEN** the page renders
  - **THEN** the page does not contain `</script><script>alert(1)`
- **Scenario: Sign-in page carries its data**
  - **WHEN** a signed-out browser opens `/` in production
  - **THEN** the page holds the `app-props` script and loads `/assets/client.js`

### Requirement: Public pages need nobody signed in

The web app SHALL serve `/about` and `/privacy` with status 200 to anyone without asking the server, titled "About · Weather Forecast for Linear" and "Privacy · Weather Forecast for Linear" with a description meta tag, and in production with no script and no embedded data; `/about` alone offers the board to a browser holding an `lw_session` cookie, whether or not that session is still valid. <!-- verify: should /privacy also offer "Open your board" to a browser with a session, as /about does? -->

- **Scenario: About served without the server**
  - **GIVEN** a browser holding the cookie `lw_session=abc`
  - **WHEN** it opens `/about`
  - **THEN** it gets 200, the title "About · Weather Forecast for Linear", "Open your board" instead of a link to `/auth/login`, and no request reaches the server
- **Scenario: Public page ships no script**
  - **WHEN** a browser opens `/privacy` in production
  - **THEN** the page has no `app-props` script and does not load `/assets/client.js`
- **Scenario: About without a session offers sign-in**
  - **WHEN** a browser with no `lw_session` cookie opens `/about`
  - **THEN** the page links to `/auth/login` and does not say "Open your board"

### Requirement: Chrome arrives in the page's sky colour

Every page SHALL arrive with its `theme-color` and page background already set: the board in the top colour of its team's sky (partly cloudy, `#cfe2ff`, when no team weather loaded), and the sign-in, Linear-unavailable, `/about` and `/privacy` pages in the sunset, theme `#46246b` over a `#1f1747` background.

- **Scenario: Storm team's board**
  - **GIVEN** a signed-in viewer whose team is in a storm
  - **WHEN** `/` renders
  - **THEN** the page carries `<meta name="theme-color" content="#2a2843" />` and a `#2a2843` background
- **Scenario: Board that couldn't load its team**
  - **GIVEN** a signed-in viewer whose board was rate limited
  - **WHEN** `/` renders
  - **THEN** the theme colour and background are `#cfe2ff`
- **Scenario: Public pages are the sunset**
  - **WHEN** any browser, with or without a session, opens `/about`
  - **THEN** the theme colour is `#46246b` and the background `#1f1747`
