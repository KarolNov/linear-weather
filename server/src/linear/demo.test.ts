import { describe, expect, it, vi } from "vitest";
import { lastDay } from "../domain/away-status";
import { addDays, becomesUrgentOn, classify, DEFAULT_RULES } from "../domain/quadrant";
import { DEMO_OPS_TEAM, DEMO_TEAM, DEMO_VIEWER, DemoLinear, demoIssues, inMemory } from "./demo";
import {
  CurrentCycleIssuesDocument,
  OpenIssuesDocument,
  type OpenIssuesQuery,
  ReassignIssueDocument,
  TeamsDocument,
  TeamsMembersDocument,
  ViewerDocument,
} from "./generated";
import { fetchOpenIssues, type IssueCard, type OpenIssue } from "./team-issues";

/** Issues as the batched query returns them: tagged with their team. */
const ofTeam = (issues: IssueCard[], id: string): OpenIssue[] =>
  issues.map((issue) => ({ ...issue, team: { id } }));

const TODAY = "2026-10-18";
const issues = demoIssues(TODAY);

const quadrant =
  (today = TODAY) =>
  (issue: IssueCard) =>
    classify({ ...issue, priority: issue.priority as 0 | 1 | 2 | 3 | 4 }, DEFAULT_RULES, today)
      .quadrant;
const isUrgent = (issue: IssueCard) => becomesUrgentOn(issue, DEFAULT_RULES, TODAY) === TODAY;

describe("demoIssues", () => {
  it("is the same every time for the same day", () => {
    expect(demoIssues(TODAY)).toEqual(issues);
  });

  // @scenario linear/demo: Tomorrow shifts every due date by a day
  it("keeps due dates relative to today", () => {
    const tomorrow = demoIssues("2026-10-19");
    expect(tomorrow.map((i) => i.dueDate)).toEqual(
      issues.map((i) => (i.dueDate ? addDays(i.dueDate, 1) : null)),
    );
    expect(tomorrow.map(quadrant("2026-10-19"))).toEqual(issues.map(quadrant()));
  });

  it("gives every issue its own id and identifier", () => {
    expect(new Set(issues.map((i) => i.id)).size).toBe(issues.length);
    expect(new Set(issues.map((i) => i.identifier)).size).toBe(issues.length);
  });

  it("covers every case the board shows", () => {
    expect(new Set(issues.map(quadrant()))).toEqual(
      new Set(["do", "schedule", "delegate", "drop"]),
    );
    expect(new Set(issues.map((i) => i.priority))).toEqual(new Set([0, 1, 2, 3, 4]));
    expect(issues.some((i) => i.dueDate !== null && i.dueDate < TODAY)).toBe(true);
    expect(issues.some((i) => i.dueDate === TODAY)).toBe(true);
    expect(issues.some((i) => i.dueDate === null)).toBe(true);
    expect(issues.some((i) => i.estimate === null)).toBe(true);
    expect(issues.some((i) => i.assignee === null)).toBe(true);
  });

  // @scenario linear/demo: Avengers' loads
  // @scenario linear/demo: Wanda has an empty plate
  it("gives each Avenger the load the sign-in preview shows", () => {
    const byName = new Map<string, IssueCard[]>();
    for (const issue of issues) {
      const name = issue.assignee?.name ?? "Unassigned";
      byName.set(name, [...(byName.get(name) ?? []), issue]);
    }
    const load = Object.fromEntries(
      [...byName].map(([name, theirs]) => [
        name,
        {
          urgent: theirs.filter(isUrgent).length,
          overdue: theirs.filter((i) => i.dueDate !== null && i.dueDate < TODAY).length,
          undated: theirs.filter((i) => i.dueDate === null).length,
        },
      ]),
    );
    expect(load).toMatchObject({
      "Tony Stark": { urgent: 11, overdue: 0 },
      "Steve Rogers": { urgent: 2 },
      "Natasha Romanoff": { urgent: 4, overdue: 0 },
      "Bruce Banner": { urgent: 6 },
      "Thor Odinson": { urgent: 0, undated: 7 },
      "Clint Barton": { urgent: 1 },
    });
    expect(load["Wanda Maximoff"]).toBeUndefined();
  });

  it("only assigns issues to members of the team", () => {
    const members = new Set(DEMO_TEAM.members.map((m) => m.id));
    for (const { assignee } of issues) if (assignee) expect(members).toContain(assignee.id);
  });
});

describe("DemoLinear", () => {
  const demo = new DemoLinear({ today: TODAY });

  // @scenario linear/demo: Handed over and back
  it("keeps only issues handed to someone other than whoever the demo gives them to", async () => {
    const assignments = inMemory();
    const linear = new DemoLinear({ today: TODAY, assignments });
    // AVG-10 is Tony's.
    const handed = await linear.request(ReassignIssueDocument, {
      id: "demo-issue-avg-10",
      assigneeId: "demo-user-wanda",
    });
    expect(handed.issueUpdate.issue?.assignee?.name).toBe("Wanda Maximoff");
    expect(assignments.assignee("demo-issue-avg-10")).toBe("demo-user-wanda");

    const back = await linear.request(ReassignIssueDocument, {
      id: "demo-issue-avg-10",
      assigneeId: "demo-user-tony",
    });
    expect(back.issueUpdate.issue?.assignee?.name).toBe("Tony Stark");
    expect(assignments.assignee("demo-issue-avg-10")).toBeUndefined();
  });

  // @scenario linear/demo: Not to someone off the team
  it("won't hand an issue to someone off its team, as Linear won't to someone it doesn't know", async () => {
    await expect(
      new DemoLinear({ today: TODAY }).request(ReassignIssueDocument, {
        id: "demo-issue-avg-10",
        assigneeId: "demo-user-phil",
      }),
    ).rejects.toThrow("Entity not found: User");
  });

  // @scenario linear/demo: Fury is on no team, so the board opens on the first
  it("lists the Avengers then S.H.I.E.L.D. Ops, with Fury on neither", async () => {
    const { teams, viewer } = await demo.request(TeamsDocument);
    expect(teams.nodes.map(({ name }) => name)).toEqual(["Avengers", "S.H.I.E.L.D. Ops"]);
    expect(viewer.teams.nodes).toEqual([]);
  });

  // @scenario linear/demo: The current cycle's issues
  it("puts seven issues in a current cycle that ends 10 days from today", async () => {
    const { issues: inCycle } = await demo.request(CurrentCycleIssuesDocument, {
      teamIds: [DEMO_TEAM.id, DEMO_OPS_TEAM.id],
      first: 250,
      after: null,
    });
    const identifiers = [...issues, ...demoIssues(TODAY, DEMO_OPS_TEAM.id)];
    const identifierOf = (id: string) => identifiers.find((i) => i.id === id)?.identifier;
    expect(inCycle.nodes.map(({ id }) => identifierOf(id)).toSorted()).toEqual(
      ["AVG-1", "AVG-2", "AVG-4", "AVG-16", "AVG-34", "AVG-43", "OPS-6"].toSorted(),
    );
    for (const { cycle } of inCycle.nodes) {
      expect(cycle?.endsAt).toBe(`${addDays(TODAY, 10)}T00:00:00.000Z`);
    }
  });

  // @scenario linear/demo: Signed in as Nick Fury
  it("signs you in as Nick Fury", async () => {
    expect(await demo.request(ViewerDocument)).toEqual({ viewer: DEMO_VIEWER });
  });

  it("serves the team's issues through the same code as Linear", async () => {
    expect(await fetchOpenIssues(demo, [DEMO_TEAM.id])).toEqual(ofTeam(issues, DEMO_TEAM.id));
  });

  // @scenario linear/demo: Unknown teams are left out
  it("serves several teams' issues and members at once", async () => {
    const both = await fetchOpenIssues(demo, [DEMO_TEAM.id, DEMO_OPS_TEAM.id]);
    expect(both).toEqual([
      ...ofTeam(issues, DEMO_TEAM.id),
      ...ofTeam(demoIssues(TODAY, DEMO_OPS_TEAM.id), DEMO_OPS_TEAM.id),
    ]);
    const { teams } = await demo.request(TeamsMembersDocument, {
      teamIds: [DEMO_OPS_TEAM.id, "some-other-team"],
      first: 2,
    });
    expect(teams.nodes.map(({ id }) => id)).toEqual([DEMO_OPS_TEAM.id]);
    const members = teams.nodes[0]?.members.nodes ?? [];
    expect(members.map(({ id }) => id)).toEqual(DEMO_OPS_TEAM.members.map(({ id }) => id));
    // With their statuses as Linear has them.
    expect(members.find(({ name }) => name === "Maria Hill")).toMatchObject({
      statusEmoji: "🎧",
      statusLabel: "Heads down",
      statusUntilAt: null,
    });
  });

  // @scenario linear/demo: Clint's vacation ends the day after tomorrow
  it("puts Clint on vacation until the end of the day after tomorrow", async () => {
    const clint = (await fetchOpenIssues(demo, [DEMO_TEAM.id])).find(
      ({ assignee }) => assignee?.name === "Clint Barton",
    )?.assignee;
    expect(clint).toMatchObject({ statusEmoji: "🌴", statusLabel: "On vacation" });
    expect(clint && lastDay(clint.statusUntilAt as string, clint.timezone)).toBe(addDays(TODAY, 2));
  });

  // @scenario linear/demo: Paged like Linear
  it("pages like Linear", async () => {
    const pages: OpenIssue[][] = [];
    let after: string | null = null;
    for (;;) {
      const { issues: page }: OpenIssuesQuery = await demo.request(OpenIssuesDocument, {
        teamIds: [DEMO_TEAM.id],
        first: 20,
        after,
      });
      pages.push(page.nodes);
      if (!page.pageInfo.hasNextPage) break;
      after = page.pageInfo.endCursor;
    }
    expect(pages.map((p) => p.length)).toEqual([20, 20, issues.length - 40]);
    expect(pages.flat()).toEqual(ofTeam(issues, DEMO_TEAM.id));
  });

  // @scenario linear/demo: Unknown teams are left out
  it("has no issues for other teams", async () => {
    expect(await fetchOpenIssues(demo, ["some-other-team"])).toEqual([]);
  });

  it("defaults to the current date", async () => {
    vi.useFakeTimers({ now: new Date("2026-10-19T23:59:59Z") });
    try {
      expect(await fetchOpenIssues(new DemoLinear(), [DEMO_TEAM.id])).toEqual(
        ofTeam(demoIssues("2026-10-19"), DEMO_TEAM.id),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  // @scenario linear/demo: A cursor it didn't issue
  it("rejects cursors it didn't issue", async () => {
    await expect(
      demo.request(OpenIssuesDocument, { teamIds: [DEMO_TEAM.id], first: 20, after: "abc" }),
    ).rejects.toThrow("Not a demo cursor");
  });
});
