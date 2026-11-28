# api/sign-in

## Purpose

Sign in with Linear over OAuth with PKCE, keep the session's tokens server-side and fresh, sign out and revoke them, and take a personal API key when run locally.

## Requirements

### Requirement: Starting sign-in

A GET to /auth/login SHALL redirect to Linear's consent screen asking for the scopes `read,write` as the user (`actor=user`), with a fresh random state and a PKCE S256 challenge, and MUST set a pending-login cookie holding that state and its verifier, scoped to path /auth, httpOnly, SameSite Lax, Secure on https, and expiring after 10 minutes.

- **Scenario: Redirect to Linear's consent screen** <!-- accepted -->
  - **WHEN** someone opens /auth/login on `http://localhost:5173`
  - **THEN** they get a 302 to `https://linear.app/oauth/authorize` with `response_type=code`, `scope=read,write`, `actor=user`, `code_challenge_method=S256`, a 43-character challenge and a redirect URI of `http://localhost:5173/auth/callback`, and a pending-login cookie whose state matches the one in the redirect

### Requirement: Declined sign-in

When Linear sends the browser back to /auth/callback with an error, the callback SHALL redirect to `/?auth_error=` followed by that error, without checking the state or pending-login cookie.

- **Scenario: User declines on Linear** <!-- accepted -->
  - **WHEN** /auth/callback is opened with `error=access_denied` and no pending-login cookie
  - **THEN** it redirects to `/?auth_error=access_denied`

### Requirement: Callback must match the pending login

The callback MUST answer 400 with the text "This sign-in link expired or didn't come from us. Please sign in again." and make no call to Linear when the code or state is missing, the pending-login cookie is missing, or the state differs from the one in that cookie; every callback clears the pending-login cookie, so it works once.

- **Scenario: Forged state** <!-- accepted -->
  - **GIVEN** a sign-in was started in this browser
  - **WHEN** /auth/callback is opened with a valid code but `state=forged`
  - **THEN** the answer is 400 and Linear is never called
- **Scenario: Pending-login cookie gone** <!-- accepted -->
  - **GIVEN** a sign-in was started, but the browser no longer sends the pending-login cookie (for example after 10 minutes)
  - **WHEN** /auth/callback is opened with the right code and state
  - **THEN** the answer is 400

### Requirement: Token exchange failure

When Linear refuses to exchange the code for tokens, the callback SHALL redirect to `/?auth_error=token_exchange_failed` and MUST NOT set a session cookie or touch a session the browser already has.

- **Scenario: Linear rejects the code** <!-- accepted -->
  - **GIVEN** a sign-in was started in this browser
  - **WHEN** /auth/callback arrives with a code Linear rejects and the matching state
  - **THEN** it redirects to `/?auth_error=token_exchange_failed` and no session cookie is set

### Requirement: Successful sign-in starts a session

On a successful exchange the callback SHALL start a new session, set a session cookie holding an opaque random value (path /, httpOnly, SameSite Lax, Secure on https, lasting 30 days from sign-in), and redirect to /; Linear's tokens MUST stay on the server, stored under a hash of the cookie value rather than the value itself, and never reach the browser.

- **Scenario: Code exchanged, user signed in** <!-- accepted -->
  - **GIVEN** a sign-in was started in this browser
  - **WHEN** /auth/callback arrives with a good code and the matching state
  - **THEN** the server sends Linear the code, the PKCE verifier from the pending-login cookie and the same redirect URI, answers 302 to /, and sets the session cookie with a 30-day Max-Age, Path=/, HttpOnly and SameSite=Lax
- **Scenario: Requests act as the signed-in user** <!-- accepted -->
  - **GIVEN** someone is signed in
  - **WHEN** they ask for the viewer
  - **THEN** Linear is called with their own access token as a Bearer token and they get their own name and workspace
- **Scenario: Session cookie does not slide** <!-- accepted -->
  - **GIVEN** someone signed in 29 days ago and has used the app daily
  - **WHEN** another day passes
  - **THEN** the browser drops the session cookie and they read as signed out

### Requirement: Signing in again replaces the old session

A successful sign-in from a browser that already has a session SHALL forget that session and revoke both its access and refresh tokens at Linear, so the old cookie reads as signed out.

- **Scenario: Second sign-in in the same browser** <!-- accepted -->
  - **GIVEN** a browser is signed in with access token 1 and refresh token 1
  - **WHEN** it completes another sign-in
  - **THEN** Linear is asked to revoke access token 1 and refresh token 1, and the old session cookie reads as signed out

### Requirement: Tokens refreshed before they expire

When a session's access token expires within 5 minutes, the server SHALL use the refresh token to get a new pair from Linear before calling Linear, and save it to the session; when Linear's refresh answer leaves out a refresh token, the session MUST keep the old one. A token Linear sent no expiry for is never refreshed.

- **Scenario: Access token about to expire** <!-- accepted -->
  - **GIVEN** someone signed in with an access token that expires in 60 seconds
  - **WHEN** they ask for the viewer
  - **THEN** the server refreshes with refresh token 1 and calls Linear with the new access token 2
- **Scenario: Refresh answer without a refresh token** <!-- accepted -->
  - **GIVEN** a session's access token is about to expire and Linear's refresh answer carries only a new access token
  - **WHEN** the next request needs a refresh again
  - **THEN** it refreshes with the original refresh token

### Requirement: Failed refresh

A refresh that Linear answers with a 4xx (the token was revoked or the app uninstalled) SHALL forget the session, so the person reads as signed out; any other refresh failure (network error, 5xx) MUST fail that request and keep the session so a later request can retry. A session whose access token is expiring and that has no refresh token MUST read as signed out.

- **Scenario: Linear rejects the refresh token** <!-- accepted -->
  - **GIVEN** a session's access token is about to expire and Linear answers the refresh with 400 invalid_grant
  - **WHEN** they ask for the viewer
  - **THEN** they read as signed out, and later requests with the same cookie read as signed out without asking Linear
- **Scenario: Linear unreachable during refresh** <!-- accepted -->
  - **GIVEN** a session's access token is about to expire and the refresh call fails with a 503
  - **WHEN** they make a request
  - **THEN** that request fails, and the next request tries the refresh again with the same session
- **Scenario: Expiring with no refresh token** <!-- accepted -->
  - **GIVEN** a session holds an access token expiring in 2 minutes and no refresh token
  - **WHEN** they make a request
  - **THEN** they read as signed out and the session is forgotten

### Requirement: Signing out

A POST to /auth/logout SHALL forget the session, ask Linear to revoke both its access and refresh tokens, clear the session cookie, and answer 303 to /; /auth/logout MUST NOT answer GET. Revocation is best effort: when Linear can't be reached or refuses, sign-out still completes.

- **Scenario: Sign out revokes both tokens** <!-- accepted -->
  - **GIVEN** someone is signed in with access token 1 and refresh token 1
  - **WHEN** they POST /auth/logout
  - **THEN** the answer is 303, the session cookie is cleared with Max-Age=0, Linear is asked (with the app's client secret) to revoke access token 1 and refresh token 1, and the old cookie reads as signed out
- **Scenario: Logout by GET** <!-- accepted -->
  - **WHEN** someone opens /auth/logout with GET
  - **THEN** the answer is 404
- **Scenario: Revocation fails** <!-- accepted -->
  - **GIVEN** someone is signed in and Linear's revoke endpoint is down
  - **WHEN** they POST /auth/logout
  - **THEN** they still get 303 to /, the cookie is cleared and they read as signed out

### Requirement: Personal API key when run locally

When a request has no usable session and the server is configured with a personal Linear API key, it SHALL call Linear with that key, sent as-is without "Bearer", but only when the request's host is `localhost`, `127.0.0.1` or `[::1]`; anywhere else the key MUST be ignored and the request reads as signed out.

- **Scenario: Dev key when run locally** <!-- accepted -->
  - **GIVEN** the server has a personal API key and no one is signed in
  - **WHEN** a request to `http://localhost:5173` asks for the viewer
  - **THEN** Linear is called with the key as the Authorization header and the viewer comes back
- **Scenario: Dev key ignored when deployed** <!-- accepted -->
  - **GIVEN** the server has a personal API key and no one is signed in
  - **WHEN** a request to `https://weather.example.com` asks for the board
  - **THEN** the viewer is null and Linear is never called
- **Scenario: Session wins over the dev key** <!-- accepted -->
  - **GIVEN** the server has a personal API key and someone is signed in locally
  - **WHEN** they ask for the viewer
  - **THEN** Linear is called with their own Bearer token, not the key
