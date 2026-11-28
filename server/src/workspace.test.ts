import { describe, expect, it, vi } from "vitest";
import { LinearInvalidInputError, LinearRateLimitError, type LinearSource } from "./linear/client";
import { DEMO_OPS_TEAM, DEMO_TEAM, DemoLinear } from "./linear/demo";
import { fieldAt } from "./linear/document-shape";
import {
  IssueByIdDocument,
  OpenIssuesDocument,
  TeamsDocument,
  TeamsMembersDocument,
  type TypedDocumentString,
  ViewerDocument,
} from "./linear/generated";
import type { IssueCard } from "./linear/team-issues";
import { Workspace } from "./workspace";

const today = "2026-10-18";

/** A tiny workspace: answers each query with the given result, and counts what it was asked. */
function linear(...answers: [TypedDocumentString<unknown, never>, unknown][]) {
  const byQuery = new Map(answers.map(([document, result]) => [document.toString(), result]));
  const asked: string[] = [];
  const source: LinearSource = {
    request: async (document: { toString(): string }, ..._variables: unknown[]) => {
      const query = document.toString();
      if (!byQuery.has(query)) throw new Error(`unexpected query ${query}`);
      asked.push(query);
      return byQuery.get(query) as never;
    },
  };
  return { source, asked };
}

/** The `Teams` answer: every team the viewer can see, and the ones they're on. */
function teams(all: { id: string; name: string; key: string }[], theirs: string[] = []) {
  return { teams: { nodes: all }, viewer: { teams: { nodes: theirs.map((id) => ({ id })) } } };
}

/** One page of the `OpenIssues` answer, every issue on team `t`. */
const page = (nodes: IssueCard[], teamId = "t") => ({
  issues: {
    nodes: nodes.map((n) => ({ ...n, team: { id: teamId } })),
    pageInfo: { hasNextPage: false, endCursor: null },
  },
});

/** The `TeamsMembers` answer. */
const members = (...teams: [id: string, people: (typeof ada)[]][]) => ({
  teams: { nodes: teams.map(([id, people]) => ({ id, members: { nodes: people } })) },
});

const ada = {
  id: "u-ada",
  name: "Ada",
  avatarUrl: null,
  statusEmoji: null,
  statusLabel: null,
  statusUntilAt: null,
  timezone: null,
};
const grace = {
  id: "u-grace",
  name: "Grace",
  avatarUrl: null,
  statusEmoji: null,
  statusLabel: null,
  statusUntilAt: null,
  timezone: null,
};
const linus = {
  id: "u-linus",
  name: "Linus",
  avatarUrl: null,
  statusEmoji: null,
  statusLabel: null,
  statusUntilAt: null,
  timezone: null,
};

function issue(n: number, fields: Partial<IssueCard>): IssueCard {
  return {
    id: `i-${n}`,
    identifier: `ENG-${n}`,
    title: `Issue ${n}`,
    url: `https://linear.app/acme/issue/ENG-${n}`,
    dueDate: null,
    priority: 3,
    estimate: null,
    assignee: null,
    state: { name: "Todo", type: "unstarted" },
    ...fields,
  };
}

describe("Workspace.team", () => {
  // @scenario linear/workspace: Teams sorted by name
  it("lists teams by name and defaults to the first when none is asked for", async () => {
    const workspace = new Workspace(new DemoLinear({ today }));
    expect((await workspace.teams()).map((t) => t.name)).toEqual(["Avengers", "S.H.I.E.L.D. Ops"]);
    expect((await workspace.team())?.id).toBe(DEMO_TEAM.id);
  });

  // @scenario api/schema: Unknown id falls back to the default
  // @scenario linear/workspace: Asked-for team is used
  // @scenario linear/workspace: Unknown team falls back to the default
  it("finds the team asked for, and falls back to the default for an unknown one", async () => {
    const workspace = new Workspace(new DemoLinear({ today }));
    expect((await workspace.team({ id: DEMO_OPS_TEAM.id }))?.id).toBe(DEMO_OPS_TEAM.id);
    expect((await workspace.team({ id: "nope" }))?.id).toBe(DEMO_TEAM.id);
  });

  // @scenario linear/workspace: Asked-for team by key, any case
  it("finds the team asked for by its key, in any case", async () => {
    const workspace = new Workspace(new DemoLinear({ today }));
    expect((await workspace.team({ key: "ops" }))?.id).toBe(DEMO_OPS_TEAM.id);
    expect((await workspace.team({ key: "OPS" }))?.id).toBe(DEMO_OPS_TEAM.id);
    expect((await workspace.team({ key: "nope" }))?.id).toBe(DEMO_TEAM.id);
  });

  // @scenario api/schema: Unknown id falls back to the default
  // @scenario linear/workspace: Default prefers a team the viewer is on
  it("defaults to a team the viewer is on rather than the first by name", async () => {
    const eng = { id: "t-eng", name: "Engineering", key: "ENG" };
    const accounts = { id: "t-acc", name: "Accounts", key: "ACC" };
    const { source } = linear([TeamsDocument, teams([eng, accounts], [eng.id])]);
    expect(await new Workspace(source).team()).toEqual(eng);
  });

  // @scenario linear/workspace: Team work goes out before the team list answers
  it("asks for the requested team's work alongside the team list", async () => {
    const order: string[] = [];
    let releaseTeams = () => {};
    const teamsAnswered = new Promise<void>((resolve) => {
      releaseTeams = resolve;
    });
    const source: LinearSource = {
      request: async (document: { toString(): string }, ...variables: unknown[]) => {
        const query = document.toString();
        if (query === TeamsDocument.toString()) {
          order.push("teams");
          await teamsAnswered;
          return teams([{ id: "t", name: "Eng", key: "ENG" }]) as never;
        }
        const { teamIds } = variables[0] as { teamIds: string[] };
        order.push(...teamIds);
        if (teamIds.join() === "gone") return members() as never;
        throw new Error("only the asked-for team should be fetched");
      },
    };
    const picking = new Workspace(source).team({ id: "gone" });
    // The asked-for team's queries go out before the team list answers.
    await vi.waitFor(() => expect(order.toSorted()).toEqual(["gone", "gone", "teams"]));
    releaseTeams();
    expect((await picking)?.id).toBe("t");
  });

  // @scenario api/schema: On no team
  // @scenario linear/workspace: No teams
  it("is null when the workspace has no teams", async () => {
    const { source } = linear([TeamsDocument, teams([])]);
    expect(await new Workspace(source).team()).toBeNull();
  });
});

describe("Workspace.teamWork", () => {
  // @scenario linear/workspace: Outsider holding the team's issue listed last
  // @scenario linear/workspace: Member with nothing assigned still listed
  it("lists members by name, then people holding the team's issues without being on it", async () => {
    const { source } = linear(
      [TeamsMembersDocument, members(["t", [linus, grace]])],
      [OpenIssuesDocument, page([issue(1, { assignee: ada }), issue(2, { assignee: grace })])],
    );
    const { people, issues } = await new Workspace(source).teamWork("t");
    expect(people.map((p) => p.name)).toEqual(["Grace", "Linus", "Ada"]);
    expect(issues.map((i) => i.id)).toEqual(["i-1", "i-2"]);
  });

  // @scenario linear/workspace: Many reads, one fetch
  it("fetches each team once however often it's asked for", async () => {
    const { source, asked } = linear(
      [TeamsDocument, teams([{ id: "t", name: "Eng", key: "ENG" }])],
      [TeamsMembersDocument, members(["t", [ada]])],
      [OpenIssuesDocument, page([issue(1, { assignee: ada })])],
    );
    const workspace = new Workspace(source);
    await Promise.all([
      workspace.team({ id: "t" }),
      workspace.teamWork("t"),
      workspace.teamWork("t"),
      workspace.teams(),
    ]);
    expect(asked.toSorted()).toEqual(
      [TeamsDocument, TeamsMembersDocument, OpenIssuesDocument].map(String).toSorted(),
    );
  });

  // @scenario linear/workspace: Unwanted prefetch stops paging
  it("stops paging a prefetched team that turns out not to be theirs", async () => {
    let releasePage!: () => void;
    const pageAnswered = new Promise<void>((resolve) => {
      releasePage = resolve;
    });
    const sent: string[] = [];
    const source: LinearSource = {
      request: async (document: { toString(): string }, ..._variables: unknown[]) => {
        const query = document.toString();
        sent.push(query);
        if (query === TeamsDocument.toString()) {
          return teams([{ id: "t", name: "Eng", key: "ENG" }]) as never;
        }
        if (query === TeamsMembersDocument.toString()) return members(["gone", []]) as never;
        await pageAnswered;
        return { issues: { nodes: [], pageInfo: { hasNextPage: true, endCursor: "1" } } } as never;
      },
    };
    const workspace = new Workspace(source);
    expect((await workspace.team({ id: "gone" }))?.id).toBe("t");
    releasePage();
    await expect(workspace.teamWork("gone")).rejects.toThrow("no longer wanted");
    expect(sent.filter((q) => q === OpenIssuesDocument.toString())).toHaveLength(1);
  });

  // @scenario linear/workspace: Three teams, two queries
  it("asks Linear about every team asked for in the same tick in one query each", async () => {
    const sent: { query: string; variables: unknown }[] = [];
    const source: LinearSource = {
      request: async (document: { toString(): string }, ...variables: unknown[]) => {
        const query = document.toString();
        sent.push({ query, variables: variables[0] });
        if (query === TeamsMembersDocument.toString()) {
          return members(["t1", [ada]], ["t2", [grace, linus]]) as never;
        }
        const { nodes } = page([issue(1, { assignee: grace })], "t2").issues;
        return {
          issues: {
            nodes: [...nodes, ...page([issue(2, {})], "t1").issues.nodes],
            pageInfo: { hasNextPage: false, endCursor: null },
          },
        } as never;
      },
    };
    const workspace = new Workspace(source);
    const [t1, t2, gone] = await Promise.allSettled(
      ["t1", "t2", "gone"].map((id) => workspace.teamWork(id)),
    );
    expect(sent.map(({ variables }) => variables)).toEqual([
      { teamIds: ["t1", "t2", "gone"], first: 3 },
      { teamIds: ["t1", "t2", "gone"], first: 250, after: null },
    ]);
    expect(t1).toMatchObject({ value: { people: [ada], issues: [{ id: "i-2" }] } });
    expect(t2).toMatchObject({ value: { people: [grace, linus], issues: [{ id: "i-1" }] } });
    // Linear leaves out teams the viewer can't see.
    expect(gone).toMatchObject({ reason: new Error("Entity not found: Team gone") });
  });
});

describe("Workspace.viewer", () => {
  // @scenario linear/workspace: Viewer read twice, asked once
  it("asks Linear for the viewer once however often it's read", async () => {
    const me = {
      id: "u-ada",
      name: "Ada",
      avatarUrl: null,
      organization: { name: "Acme", urlKey: "acme" },
    };
    const { source, asked } = linear([ViewerDocument, { viewer: me }]);
    const workspace = new Workspace(source);
    const [first, second] = await Promise.all([workspace.viewer(), workspace.viewer()]);
    expect(await workspace.viewer()).toBe(first);
    expect(second).toBe(first);
    expect(asked).toEqual([ViewerDocument.toString()]);
  });
});

describe("Workspace.teams", () => {
  // @scenario linear/workspace: One page of teams
  it("asks for one page of up to 250 teams, and of the teams the viewer is on", () => {
    expect(fieldAt(TeamsDocument, "teams").args).toEqual({ first: 250 });
    expect(fieldAt(TeamsDocument, "viewer.teams").args).toEqual({ first: 250 });
  });
});

describe("Workspace.teamWork, grouped and batched", () => {
  // @scenario linear/workspace: Unassigned issues grouped together
  it("groups issues with no assignee under no one, apart from everyone's", async () => {
    const { source } = linear(
      [TeamsMembersDocument, members(["t", [ada]])],
      [
        OpenIssuesDocument,
        page([
          issue(1, { assignee: ada }),
          issue(2, {}),
          issue(3, {}),
          issue(4, { assignee: ada }),
        ]),
      ],
    );
    const { byAssignee } = await new Workspace(source).teamWork("t");
    expect(byAssignee.get(null)?.map((i) => i.id)).toEqual(["i-2", "i-3"]);
    expect(byAssignee.get(ada.id)?.map((i) => i.id)).toEqual(["i-1", "i-4"]);
  });

  // @scenario linear/workspace: More than ten teams split the members query
  it("splits the members query into tens, and keeps one open-issues query", async () => {
    const ids = Array.from({ length: 12 }, (_, i) => `t${i + 1}`);
    const sent: { query: string; teamIds: string[] }[] = [];
    const source: LinearSource = {
      request: async (document: { toString(): string }, ...variables: unknown[]) => {
        const query = document.toString();
        const { teamIds } = variables[0] as { teamIds: string[] };
        sent.push({ query, teamIds });
        if (query === TeamsMembersDocument.toString()) {
          return members(...teamIds.map((id): [string, (typeof ada)[]] => [id, []])) as never;
        }
        return page([]) as never;
      },
    };
    const workspace = new Workspace(source);
    await Promise.all(ids.map((id) => workspace.teamWork(id)));

    const membersQueries = sent.filter((s) => s.query === TeamsMembersDocument.toString());
    expect(membersQueries.map((s) => s.teamIds.length)).toEqual([10, 2]);
    expect(membersQueries.flatMap((s) => s.teamIds)).toEqual(ids);
    const issueQueries = sent.filter((s) => s.query === OpenIssuesDocument.toString());
    expect(issueQueries.map((s) => s.teamIds)).toEqual([ids]);
  });
});

describe("Workspace.issue", () => {
  const found = {
    ...issue(7, { assignee: ada }),
    relations: { nodes: [], pageInfo: { hasNextPage: false } },
    cycle: null,
    team: { id: "t", name: "Eng", key: "ENG" },
  };
  const answering = (answer: () => unknown) => {
    const sent: unknown[] = [];
    const source: LinearSource = {
      request: async (document: { toString(): string }, ...variables: unknown[]) => {
        expect(document.toString()).toBe(IssueByIdDocument.toString());
        sent.push(variables[0]);
        return answer() as never;
      },
    };
    return { workspace: new Workspace(source), sent };
  };

  // @scenario linear/workspace: Archived issue found
  it("looks archived issues up too, and brings the issue's team", async () => {
    expect(fieldAt(IssueByIdDocument, "issues").args).toMatchObject({
      first: 1,
      includeArchived: true,
    });
    const { workspace, sent } = answering(() => ({ issues: { nodes: [found] } }));
    expect(await workspace.issue("i-7")).toMatchObject({
      id: "i-7",
      team: { id: "t", name: "Eng", key: "ENG" },
    });
    expect(sent).toEqual([{ id: "i-7" }]);
  });

  // @scenario linear/workspace: Issue the viewer can't see
  it("is null for an issue the viewer can't see", async () => {
    const { workspace } = answering(() => ({ issues: { nodes: [] } }));
    expect(await workspace.issue("someone-elses")).toBeNull();
  });

  // @scenario linear/workspace: Id Linear won't take
  it("is null for an id Linear rejects as invalid input", async () => {
    const { workspace } = answering(() => {
      throw new LinearInvalidInputError("Linear can't take that input: Argument Validation Error");
    });
    expect(await workspace.issue("not an id")).toBeNull();
  });

  // @scenario linear/workspace: Other Linear failure passed on
  it("fails with Linear's error for any other failure", async () => {
    const spent = new LinearRateLimitError(Date.now() + 60_000);
    const { workspace } = answering(() => {
      throw spent;
    });
    await expect(workspace.issue("i-7")).rejects.toBe(spent);
  });
});
