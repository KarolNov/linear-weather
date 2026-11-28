# linear/workspace

## Purpose

Linear as one request sees it: the viewer, their teams and default team, each team's people and issues fetched once and batched across teams, and one issue by id.

## Requirements

### Requirement: Viewer once per request

The workspace SHALL give the signed-in viewer's id, name, avatar and organization (name and URL key), asking Linear for them at most once per request however many times they are read.

- **Scenario: Viewer read twice, asked once** <!-- accepted -->
  - **WHEN** the viewer is read twice in one request
  - **THEN** Linear sees one viewer query and both reads get the same viewer

### Requirement: Teams by name, defaulting to one of theirs

The workspace SHALL list every team the viewer can see, sorted by name, from one query per request, and the board's team MUST be the one asked for when the viewer can see it, else the first by name the viewer is on, else the first by name, and none when there are no teams.

- **Scenario: Teams sorted by name** <!-- accepted -->
  - **GIVEN** the demo workspace with teams "S.H.I.E.L.D. Ops" and "Avengers"
  - **WHEN** the teams are listed
  - **THEN** they read "Avengers", "S.H.I.E.L.D. Ops", and with no team asked for the board's team is Avengers
- **Scenario: Asked-for team is used** <!-- accepted -->
  - **WHEN** the S.H.I.E.L.D. Ops team is asked for by id
  - **THEN** the board's team is S.H.I.E.L.D. Ops
- **Scenario: Unknown team falls back to the default** <!-- accepted -->
  - **WHEN** a team id the viewer can't see is asked for
  - **THEN** the board's team is the default, as if none had been asked for
- **Scenario: Default prefers a team the viewer is on** <!-- accepted -->
  - **GIVEN** teams Accounts and Engineering, and the viewer is only on Engineering
  - **WHEN** no team is asked for
  - **THEN** the board's team is Engineering, not Accounts
- **Scenario: No teams** <!-- accepted -->
  - **WHEN** the workspace has no teams
  - **THEN** there is no board team
- **Scenario: One page of teams** <!-- accepted -->
  - **WHEN** the teams are listed
  - **THEN** Linear is asked for at most 250 teams, and at most 250 of the teams the viewer is on

### Requirement: Team work fetched once per request

A team's work (its people, their open issues, and the open issues by assignee with unassigned ones together) SHALL be fetched from Linear at most once per request per team, however many places read it, until the team's work is forgotten.

- **Scenario: Many reads, one fetch** <!-- accepted -->
  - **WHEN** one request reads the team, its work twice and the team list
  - **THEN** Linear sees exactly one teams query, one members query and one open-issues query
- **Scenario: Unassigned issues grouped together** <!-- accepted -->
  - **GIVEN** a team has open issues with no assignee
  - **WHEN** its work is read
  - **THEN** those issues are grouped under no one, apart from every person's issues

### Requirement: People are members by name, then outsiders

A team's people SHALL be its members sorted by name, then anyone else holding one of its open issues (for example after moving teams) sorted by name; only members MUST count as people work can be handed to.

- **Scenario: Outsider holding the team's issue listed last** <!-- accepted -->
  - **GIVEN** a team whose members are Linus and Grace, and an open issue assigned to Ada, who isn't on it
  - **WHEN** the team's work is read
  - **THEN** its people are Grace, Linus, Ada, and only Grace and Linus can be handed work
- **Scenario: Member with nothing assigned still listed** <!-- accepted -->
  - **GIVEN** a member holds none of the team's open issues
  - **WHEN** the team's work is read
  - **THEN** they are among its people with no issues

### Requirement: Teams asked together share queries

Teams whose work is asked for together SHALL share Linear requests: one members query for up to 10 teams at a time, and one paged open-issues query covering all of them; a team the viewer can't see MUST fail on its own with "Entity not found: Team \<id>" while the others succeed.

- **Scenario: Three teams, two queries** <!-- accepted -->
  - **WHEN** the work of teams t1, t2 and one the viewer can't see is asked for together
  - **THEN** Linear sees one members query for all three and one open-issues query for all three at 250 a page, t1 and t2 each get only their own people and issues, and the third fails with "Entity not found: Team \<id>"
- **Scenario: More than ten teams split the members query** <!-- accepted -->
  - **WHEN** the work of 12 teams is asked for together
  - **THEN** Linear sees two members queries (10 teams and 2) and still one open-issues query

### Requirement: Asked-for team prefetched alongside the team list

When a team is asked for by id, its work SHALL be requested from Linear at the same time as the team list rather than after it; if the team turns out not to be one the viewer can see, the workspace MUST stop paging its issues once every team in that batch is unwanted, and reading its work then fails with "no longer wanted".

- **Scenario: Team work goes out before the team list answers** <!-- accepted -->
  - **WHEN** a team is asked for by id and the team list is slow to answer
  - **THEN** that team's members and open-issues queries are sent before the team list answers
- **Scenario: Unwanted prefetch stops paging** <!-- accepted -->
  - **GIVEN** a team id the viewer can't see was asked for, and its open issues have more pages
  - **WHEN** the team list answers without it
  - **THEN** Linear sees only the first page of its open issues, and reading its work fails with "no longer wanted"

### Requirement: Blockers and current cycle on demand

A team's open blockers (its open issues that block another still open issue) and its open issues in the current cycle with that cycle's last day SHALL each be fetched only when asked for, once per team per request, with teams asked together sharing one paged query.

- **Scenario: Blockers for two teams in one query** <!-- accepted -->
  - **WHEN** two teams' blockers are asked for together
  - **THEN** Linear sees one paged blockers query covering both teams, and each team gets only its own blocker ids

### Requirement: One issue by id

The workspace SHALL find one issue by its id or identifier, open, closed or archived, with its team, its blocking relations and its cycle; it MUST answer nothing, not an error, when the viewer can't see the issue or Linear rejects the id as input, and pass on any other failure.

- **Scenario: Archived issue found** <!-- accepted -->
  - **GIVEN** an issue that has been archived
  - **WHEN** it is looked up by id
  - **THEN** it comes back with its team
- **Scenario: Issue the viewer can't see** <!-- accepted -->
  - **WHEN** an issue the viewer can't see is looked up
  - **THEN** the answer is nothing
- **Scenario: Id Linear won't take** <!-- accepted -->
  - **WHEN** an id Linear rejects as invalid input is looked up
  - **THEN** the answer is nothing
- **Scenario: Other Linear failure passed on** <!-- accepted -->
  - **WHEN** Linear fails the lookup for another reason, such as a spent rate limit
  - **THEN** the lookup fails with that error
