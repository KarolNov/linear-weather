// Linear as one GraphQL request sees it. Resolvers ask for the same teams and issues from
// several places (a team, each person on it, their matrix), so each is fetched once per
// request and shared. Resolvers for different teams ask in the same tick, so DataLoader
// batches them: one members query and one issues query cover every team on the page.

import DataLoader from "dataloader";
import type { CalendarDate, LinearPriority } from "./domain/quadrant";
import { LinearInvalidInputError, type LinearSource } from "./linear/client";
import {
  type BlockingFragment,
  type InCycleFragment,
  IssueByIdDocument,
  ReassignIssueDocument,
  type TeamSummaryFragment,
  TeamsDocument,
  TeamsMembersDocument,
  ViewerDocument,
  type ViewerQuery,
} from "./linear/generated";
import {
  type Assignee,
  blocksOpenWork,
  cycleLastDay,
  fetchCurrentCycleIssues,
  fetchOpenBlockers,
  fetchOpenIssues,
  type IssueCard,
} from "./linear/team-issues";

export type Team = TeamSummaryFragment;
export type Viewer = ViewerQuery["viewer"];

/** An open issue as the matrix reads it: Linear's priority is an Int, but only ever 0–4. */
export type TeamIssue = IssueCard & { priority: LinearPriority };

/**
 * One issue with its team, its relations to tell whether it blocks open work, and its cycle to
 * tell whether that's the current one.
 */
export type SingleIssue = TeamIssue &
  BlockingFragment &
  InCycleFragment & { id: string; team: Team };

export interface TeamWork {
  /** Team members by name, then anyone else holding the team's issues, e.g. after moving teams. */
  people: Assignee[];
  /** The ids of the team's members: the people work can be handed to. */
  memberIds: ReadonlySet<string>;
  issues: TeamIssue[];
  /** The same issues by assignee id; null holds the unassigned ones. */
  byAssignee: Map<string | null, TeamIssue[]>;
}

// The members query costs ~430 complexity points a team, so 10 teams stay well under Linear's
// 10,000 cap on one query. Issues are paged at a fixed cost however many teams they cover, so
// one batch takes every team. `teamWork` already caches each team, so the loaders only batch.
const TEAMS_PER_BATCH = 10;

export class Workspace {
  private viewerLoad: Promise<Viewer> | undefined;
  private teamsLoad: Promise<{ all: Team[]; theirs: Set<string> }> | undefined;
  private readonly work = new Map<string, Promise<TeamWork>>();
  /** Teams fetched ahead that turned out not to be the viewer's: stop asking Linear about them. */
  private readonly abandoned = new Set<string>();
  private readonly members = new DataLoader<string, Assignee[]>(
    (teamIds) => this.loadMembers(teamIds),
    { maxBatchSize: TEAMS_PER_BATCH, cache: false },
  );
  private readonly openIssues = new DataLoader<string, IssueCard[]>(
    (teamIds) => this.loadOpenIssues(teamIds),
    { cache: false },
  );
  private readonly blockers = new DataLoader<string, ReadonlySet<string>>((teamIds) =>
    this.loadBlockers(teamIds),
  );
  private readonly cycles = new DataLoader<string, ReadonlyMap<string, CalendarDate>>((teamIds) =>
    this.loadCurrentCycles(teamIds),
  );

  constructor(private readonly linear: LinearSource) {}

  viewer(): Promise<Viewer> {
    this.viewerLoad ??= this.linear.request(ViewerDocument).then((r) => r.viewer);
    return this.viewerLoad;
  }

  /** Every team the viewer can see, by name. */
  async teams(): Promise<Team[]> {
    return (await this.loadTeams()).all;
  }

  /**
   * The team asked for, by id or by key (as in `OPS`, any case), else the first the viewer is
   * on, else the first by name, so a board always has something to show. Null when there are
   * no teams.
   */
  async team({ id, key }: { id?: string | null; key?: string | null } = {}): Promise<Team | null> {
    // A load by id asks for a team picked before, so fetch its work alongside the team list
    // rather than after it. If it turns out not to be one of theirs, it goes unused. A key
    // only names a team once the list is in.
    if (id) this.teamWork(id).catch(() => {});
    const { all, theirs } = await this.loadTeams();
    const asked = id
      ? all.find((t) => t.id === id)
      : key
        ? all.find((t) => t.key.toLowerCase() === key.toLowerCase())
        : undefined;
    if (id && !asked) this.abandoned.add(id);
    return asked ?? all.find((t) => theirs.has(t.id)) ?? all[0] ?? null;
  }

  /**
   * An issue the viewer can see, open or not, with its team; null when they can't, or when the
   * id isn't one Linear takes (a UUID, or an identifier like ENG-123).
   */
  async issue(id: string): Promise<SingleIssue | null> {
    try {
      const { issues } = await this.linear.request(IssueByIdDocument, { id });
      return (issues.nodes[0] as SingleIssue | undefined) ?? null;
    } catch (error) {
      if (error instanceof LinearInvalidInputError) return null;
      throw error;
    }
  }

  /**
   * Hands an issue to someone else in Linear, and forgets its team's work so the rest of the
   * request reads it from there. Null when Linear didn't make the change.
   */
  async reassign(issueId: string, userId: string): Promise<SingleIssue | null> {
    const { issueUpdate } = await this.linear.request(ReassignIssueDocument, {
      id: issueId,
      assigneeId: userId,
    });
    const issue = issueUpdate.success ? issueUpdate.issue : null;
    if (!issue) return null;
    this.work.delete(issue.team.id);
    return issue as SingleIssue;
  }

  /**
   * The ids of a team's open issues that block another still open. A separate query from the
   * team's issues, since it costs more a page and only teams counting blockers as important ask.
   */
  blockerIds(teamId: string): Promise<ReadonlySet<string>> {
    return this.blockers.load(teamId);
  }

  /**
   * A team's open issues in its current cycle, by id, with the cycle's last day. A separate query
   * from the team's issues, so teams that don't count the cycle as urgent don't pay for it on
   * every issue.
   */
  currentCycleEnds(teamId: string): Promise<ReadonlyMap<string, CalendarDate>> {
    return this.cycles.load(teamId);
  }

  teamWork(teamId: string): Promise<TeamWork> {
    let load = this.work.get(teamId);
    if (!load) {
      load = this.loadTeamWork(teamId);
      this.work.set(teamId, load);
    }
    return load;
  }

  private loadTeams() {
    this.teamsLoad ??= this.linear.request(TeamsDocument).then(({ teams, viewer }) => ({
      all: teams.nodes.toSorted((a, b) => a.name.localeCompare(b.name)),
      // Teams lists every team the viewer can see, so default to one they're on.
      theirs: new Set(viewer.teams.nodes.map((t) => t.id)),
    }));
    return this.teamsLoad;
  }

  private async loadTeamWork(teamId: string): Promise<TeamWork> {
    const [team, issues] = await Promise.all([
      this.members.load(teamId),
      this.openIssues.load(teamId),
    ]);
    const byName = (a: Assignee, b: Assignee) => a.name.localeCompare(b.name);
    const members = team.toSorted(byName);
    const memberIds = new Set(members.map((m) => m.id));
    const outsiders = new Map<string, Assignee>();
    const byAssignee = new Map<string | null, TeamIssue[]>();
    for (const issue of issues as TeamIssue[]) {
      const { assignee } = issue;
      if (assignee && !memberIds.has(assignee.id)) outsiders.set(assignee.id, assignee);
      const key = assignee?.id ?? null;
      const theirs = byAssignee.get(key);
      if (theirs) theirs.push(issue);
      else byAssignee.set(key, [issue]);
    }
    return {
      people: [...members, ...[...outsiders.values()].toSorted(byName)],
      memberIds,
      issues: issues as TeamIssue[],
      byAssignee,
    };
  }

  /** Each team's members, in the order asked. A team the viewer can't see is an error. */
  private async loadMembers(teamIds: readonly string[]): Promise<(Assignee[] | Error)[]> {
    const { teams } = await this.wanted(teamIds).request(TeamsMembersDocument, {
      teamIds: [...teamIds],
      first: teamIds.length,
    });
    const byTeam = new Map(teams.nodes.map((t) => [t.id, t.members.nodes]));
    return teamIds.map((id) => byTeam.get(id) ?? new Error(`Entity not found: Team ${id}`));
  }

  /** Each team's open issues, in the order asked, from one paged query. */
  private async loadOpenIssues(teamIds: readonly string[]): Promise<IssueCard[][]> {
    const byTeam = new Map<string, IssueCard[]>(teamIds.map((id) => [id, []]));
    for (const { team, ...issue } of await fetchOpenIssues(this.wanted(teamIds), teamIds)) {
      byTeam.get(team.id)?.push(issue);
    }
    return [...byTeam.values()];
  }

  /** Each team's open blockers, in the order asked, from one paged query. */
  private async loadBlockers(teamIds: readonly string[]): Promise<ReadonlySet<string>[]> {
    const byTeam = new Map<string, Set<string>>(teamIds.map((id) => [id, new Set()]));
    for (const issue of await fetchOpenBlockers(this.wanted(teamIds), teamIds)) {
      if (blocksOpenWork(issue)) byTeam.get(issue.team.id)?.add(issue.id);
    }
    return [...byTeam.values()];
  }

  /** Each team's open issues in its current cycle, in the order asked, from one paged query. */
  private async loadCurrentCycles(
    teamIds: readonly string[],
  ): Promise<ReadonlyMap<string, CalendarDate>[]> {
    const byTeam = new Map(teamIds.map((id) => [id, new Map<string, CalendarDate>()]));
    for (const { id, team, cycle } of await fetchCurrentCycleIssues(
      this.wanted(teamIds),
      teamIds,
    )) {
      // Filtered to an active cycle, so it has one.
      if (cycle) byTeam.get(team.id)?.set(id, cycleLastDay(cycle.endsAt));
    }
    return [...byTeam.values()];
  }

  /**
   * Linear, for as long as some of these teams are still wanted. Checked before each request,
   * so a batch holding only an abandoned prefetch stops paging.
   */
  private wanted(teamIds: readonly string[]): LinearSource {
    return {
      request: (document, ...variables) =>
        teamIds.every((id) => this.abandoned.has(id))
          ? Promise.reject(new Error(`Teams ${teamIds.join(", ")} are no longer wanted`))
          : this.linear.request(document, ...variables),
    };
  }
}
