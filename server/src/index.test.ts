import { env, exports } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { app } from "./index";
import { DEMO_TEAM } from "./linear/demo";
import { sha256Base64url } from "./session";
import { CURRENT_DOCUMENT_IDS, TRUSTED_DOCUMENTS } from "./trusted-documents";

describe("server worker", () => {
  // @scenario api/endpoint: Health reports ok
  it("reports health", async () => {
    const res = await exports.default.fetch("http://localhost/health");
    expect(await res.json()).toEqual({ ok: true });
  });

  // @scenario api/endpoint: JSON query answered
  // @scenario api/trusted-documents: Raw query runs when run locally
  it("answers a GraphQL query", async () => {
    const res = await exports.default.fetch("http://localhost/graphql", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: "{ hello }" }),
    });
    expect(await res.json()).toEqual({ data: { hello: "☀️" } });
  });
});

describe("POST /graphql", () => {
  const query = (url: string, source: string, bindings: Env = env) =>
    app.request(
      url,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query: source }),
      },
      bindings,
    );

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // @scenario api/endpoint: Demo answers without signing in
  it("answers from the demo workspace on ?demo=true", async () => {
    const res = await query(
      "http://localhost/graphql?demo=true",
      '{ viewer { name } team(id: "demo-team-ops") { name people { name } } }',
    );
    const { data } = (await res.json()) as {
      data: { viewer: { name: string }; team: { name: string; people: unknown[] } };
    };
    expect(data.viewer.name).toBe("Nick Fury");
    expect(data.team.name).toBe("S.H.I.E.L.D. Ops");
    expect(data.team.people.length).toBeGreaterThan(0);
  });

  // @scenario api/endpoint: Form bodies refused
  it.each(["application/x-www-form-urlencoded", "multipart/form-data; boundary=x", "text/plain"])(
    "refuses %s bodies, which a cross-site form can send",
    async (contentType) => {
      const res = await app.request(
        "http://localhost/graphql",
        {
          method: "POST",
          headers: { "content-type": contentType },
          body: "query=mutation%20%7B%20clearOverride(issueId%3A%20%22x%22)%20%7B%20__typename%20%7D%20%7D",
        },
        env,
      );
      expect(res.status).toBe(415);
    },
  );

  describe("in the demo", () => {
    const demo = "http://localhost/graphql?demo=true";
    const placed = `{ team(id: "demo-team-avengers") {
      rules { urgencyWindowDays }
      people { matrix { drop { id quadrantSource } } }
    } }`;
    const dropAvg1 = `mutation {
      overrideQuadrant(issueId: "demo-issue-avg-1", quadrant: DROP) {
        __typename
        ... on OverrideSuccess { issue { quadrant quadrantSource } }
      }
    }`;
    const widenWindow = `mutation {
      updateQuadrantRules(
        teamId: "demo-team-avengers"
        input: { importantFrom: 3, urgencyWindowDays: 30, noDueDate: NOT_URGENT }
      ) { __typename }
    }`;

    /** A visitor's browser: it keeps the cookies the server sets and sends them back. */
    function browser(bindings: Env = env) {
      let cookie = "";
      return async (source: string) => {
        const res = await app.request(
          demo,
          {
            method: "POST",
            headers: { "content-type": "application/json", cookie },
            body: JSON.stringify({ query: source }),
          },
          bindings,
        );
        const set = res.headers.get("set-cookie");
        if (set) cookie = set.split(";")[0] ?? "";
        return { res, body: (await res.json()) as { data: Record<string, unknown> } };
      };
    }

    /** What the board shows: the demo's rules, and which issues were dropped by hand. */
    function board(data: Record<string, unknown>) {
      const { team } = data as {
        team: {
          rules: { urgencyWindowDays: number };
          people: { matrix: { drop: { id: string; quadrantSource: string }[] } }[];
        };
      };
      const dropped = team.people.flatMap(({ matrix }) =>
        matrix.drop.filter((issue) => issue.quadrantSource === "OVERRIDE").map(({ id }) => id),
      );
      return { window: team.rules.urgencyWindowDays, dropped };
    }

    // @scenario api/endpoint: Changes kept across reloads
    it("lets a visitor change the board, keeping it in their browser across reloads", async () => {
      const visit = browser();
      expect((await visit(dropAvg1)).body.data).toEqual({
        overrideQuadrant: {
          __typename: "OverrideSuccess",
          issue: { quadrant: "DROP", quadrantSource: "OVERRIDE" },
        },
      });
      expect((await visit(widenWindow)).body.data).toEqual({
        updateQuadrantRules: { __typename: "UpdateRulesSuccess" },
      });
      expect(board((await visit(placed)).body.data)).toEqual({
        window: 30,
        dropped: ["demo-issue-avg-1"],
      });
    });

    // @scenario api/endpoint: Visitors don't see each other's demo
    it("lets a visitor hand an issue to someone else, keeping it in their browser too", async () => {
      const handOver = `mutation {
        reassignIssue(issueId: "demo-issue-avg-10", userId: "demo-user-wanda") { __typename }
      }`;
      const holder = `{ team(id: "demo-team-avengers") {
        people { name matrix { do { id } } }
      } }`;
      const holderOf = (data: Record<string, unknown>) =>
        (
          data as { team: { people: { name: string; matrix: { do: { id: string }[] } }[] } }
        ).team.people.find((p) => p.matrix.do.some((issue) => issue.id === "demo-issue-avg-10"))
          ?.name;

      const visit = browser();
      expect((await visit(handOver)).body.data).toEqual({
        reassignIssue: { __typename: "ReassignSuccess" },
      });
      expect(holderOf((await visit(holder)).body.data)).toBe("Wanda Maximoff");
      // Nobody else's demo changes.
      expect(holderOf((await browser()(holder)).body.data)).toBe("Tony Stark");
    });

    // @scenario api/endpoint: Visitors don't see each other's demo
    // @scenario linear/demo: Two visitors don't see each other's changes
    it("keeps each visitor's changes from every other visitor", async () => {
      await browser()(dropAvg1);
      expect(board((await browser()(placed)).body.data)).toEqual({ window: 14, dropped: [] });
    });

    // @scenario api/endpoint: No cookie when nothing changed
    // @scenario linear/demo: Cookie only when something changed
    it("sets no cookie when nothing changed", async () => {
      const { res } = await browser()(placed);
      expect(res.headers.get("set-cookie")).toBeNull();
    });

    // @scenario api/endpoint: Changes kept across reloads
    it("never touches D1, queries or mutations", async () => {
      // Placements falls back to the defaults when D1 fails, so record use rather than throw.
      const used: string[] = [];
      const watched = new Proxy(env.DB, {
        get: (target, property) => {
          used.push(String(property));
          return Reflect.get(target, property);
        },
      });
      const visit = browser({ ...env, DB: watched });
      for (const source of [dropAvg1, widenWindow, placed]) {
        expect((await visit(source)).body).not.toHaveProperty("errors");
      }
      expect(board((await visit(placed)).body.data).dropped).toEqual(["demo-issue-avg-1"]);
      expect(used).toEqual([]);
    });
  });

  // @scenario api/schema: Linear fails on teams only
  // @scenario api/endpoint: Rate limit spent on one field
  it("says when Linear's rate limit is spent, and when to retry, keeping the rest", async () => {
    const resetAt = Date.now() + 60_000;
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const { query } = (await new Request(input, init).json()) as { query: string };
      if (query.includes("viewer {\n    id")) {
        return Response.json({
          data: {
            viewer: {
              id: "u",
              name: "Ada",
              avatarUrl: null,
              organization: { name: "Acme", urlKey: "acme" },
            },
          },
        });
      }
      return Response.json(
        { errors: [{ message: "Rate limit exceeded", extensions: { code: "RATELIMITED" } }] },
        { status: 400, headers: { "x-ratelimit-requests-reset": String(resetAt) } },
      );
    });
    const res = await query("http://localhost/graphql", "{ viewer { name } teams { name } }", {
      ...env,
      LINEAR_API_KEY: "lin_api_dev",
    });
    const body = (await res.json()) as {
      data: unknown;
      errors: { path: string[]; extensions: unknown }[];
    };
    expect(body.data).toEqual({ viewer: { name: "Ada" }, teams: null });
    expect(body.errors).toMatchObject([
      { path: ["teams"], extensions: { code: "RATE_LIMITED", resetAt } },
    ]);
  });
});

describe("off localhost", () => {
  const deployed = "https://linear-weather.example/graphql?demo=true";
  const post = (body: unknown) =>
    app.request(
      deployed,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      },
      env,
    );
  const boardId = CURRENT_DOCUMENT_IDS.Board;

  // @scenario api/trusted-documents: Board query by id when deployed
  it("runs the board's operations by id", async () => {
    const res = await post({ documentId: boardId, variables: { teamId: null } });
    expect(res.status).toBe(200);
    const { data, errors } = (await res.json()) as {
      data: { viewer: { name: string } };
      errors?: unknown;
    };
    expect(errors).toBeUndefined();
    expect(data.viewer.name).toBe("Nick Fury");
  });

  // @scenario api/trusted-documents: Raw query refused when deployed
  it("refuses a query of its own", async () => {
    const res = await post({ query: "{ hello }" });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      errors: [{ extensions: { code: "PERSISTED_QUERY_ONLY" } }],
    });
  });

  // @scenario api/trusted-documents: Unknown id
  it("refuses an id it doesn't know", async () => {
    const res = await post({ documentId: "sha256:0000" });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({
      errors: [{ extensions: { code: "PERSISTED_QUERY_NOT_FOUND" } }],
    });
  });

  // @scenario api/trusted-documents: An older board's id still runs
  it("still runs an older board's operation by its old id", async () => {
    const older = Object.keys(TRUSTED_DOCUMENTS).find(
      (id) =>
        !Object.values(CURRENT_DOCUMENT_IDS).includes(id as never) &&
        TRUSTED_DOCUMENTS[id]?.includes("query Board("),
    );
    expect(older).toBeDefined();
    const res = await post({ documentId: older, variables: { teamId: null } });
    expect(res.status).toBe(200);
    const { data, errors } = (await res.json()) as {
      data: { viewer: { name: string } };
      errors?: unknown;
    };
    expect(errors).toBeUndefined();
    expect(data.viewer.name).toBe("Nick Fury");
  });

  // @scenario api/trusted-documents: Non-string id
  it.each([123, null])("refuses a documentId of %s", async (documentId) => {
    const res = await post({ documentId });
    expect(res.status).toBe(400);
    const { errors } = (await res.json()) as {
      errors: { message: string; extensions: { code: string } }[];
    };
    expect(errors[0]?.extensions.code).toBe("PERSISTED_QUERY_NOT_FOUND");
    expect(errors[0]?.message).toContain(String(documentId));
  });

  // @scenario api/trusted-documents: Id and query together
  it("refuses an id and a query together", async () => {
    const res = await post({ documentId: boardId, query: "{ hello }" });
    expect(res.status).toBe(400);
  });

  describe("subscriptions, which a browser's EventSource sends as GET", () => {
    const listen = (teamId: string, documentId: string = CURRENT_DOCUMENT_IDS.TeamWeather) => {
      const params = new URLSearchParams({ documentId, variables: JSON.stringify({ teamId }) });
      return app.request(
        `${deployed}&${params}`,
        { headers: { accept: "text/event-stream" } },
        env,
      );
    };
    /** The stream's text until it ends, or as far as `until` shows up. */
    async function read(res: Response, until?: string): Promise<string> {
      const reader = (res.body as ReadableStream<Uint8Array>).getReader();
      const decoder = new TextDecoder();
      let text = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (value) text += decoder.decode(value, { stream: true });
        if (done || (until && text.includes(until))) break;
      }
      await reader.cancel();
      return text;
    }

    // @scenario api/trusted-documents: Subscription streams by id over GET
    it("streams the board's subscription by id", async () => {
      const res = await listen(DEMO_TEAM.id);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toContain("text/event-stream");
      // A new day is the demo's first update; until then the stream only keeps itself alive.
      expect(await read(res, ":\n\n")).toBe(":\n\n");
    });

    it("answers a team the viewer can't see with an error, and ends", async () => {
      const text = await read(await listen("not-a-team"));
      expect(text).toContain("event: next");
      expect(text).toContain("TEAM_NOT_FOUND");
      expect(text).toContain("event: complete");
    });

    // @scenario api/trusted-documents: Unknown id over GET
    it("refuses an id it doesn't know", async () => {
      const res = await listen(DEMO_TEAM.id, "sha256:0000");
      expect(res.status).toBe(400);
    });

    // @scenario api/trusted-documents: Mutation id over GET refused
    it("won't run a mutation's id over GET, which a cross-site link could send", async () => {
      const params = new URLSearchParams({
        documentId: CURRENT_DOCUMENT_IDS.OverrideQuadrant,
        variables: JSON.stringify({ issueId: "demo-issue-avg-1", quadrant: "DROP" }),
      });
      const res = await app.request(`${deployed}&${params}`, {}, env);
      expect(res.status).toBe(405);
      expect(res.headers.get("set-cookie")).toBeNull();
    });
  });

  // @scenario api/endpoint: No GraphiQL when deployed
  it("doesn't serve GraphiQL", async () => {
    const res = await app.request(deployed, { headers: { accept: "text/html" } }, env);
    expect(await res.text()).not.toContain("GraphiQL");
  });
});

describe("on localhost", () => {
  // @scenario api/query-limits: Refused when run locally, before running
  it("refuses a query past the limits", async () => {
    const deep = `{ teams { people { matrix { do { assignee {
      matrix { do { assignee { matrix { do { id } } } } }
    } } } } } }`;
    const res = await app.request(
      "http://localhost/graphql?demo=true",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query: deep }),
      },
      env,
    );
    const { errors } = (await res.json()) as { errors: { extensions: { code: string } }[] };
    expect(errors.map((e) => e.extensions.code)).toEqual(["QUERY_TOO_DEEP", "QUERY_TOO_COSTLY"]);
  });

  // @scenario api/endpoint: GraphiQL when run locally
  it("serves GraphiQL", async () => {
    const res = await app.request(
      "http://localhost/graphql",
      { headers: { accept: "text/html" } },
      env,
    );
    expect(await res.text()).toContain("GraphiQL");
  });
});

describe("the day", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  const todayAt = async (instant: string) => {
    vi.useFakeTimers({ now: new Date(instant), toFake: ["Date"] });
    const res = await app.request(
      "http://localhost/graphql?demo=true",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query: "{ today }" }),
      },
      env,
    );
    return ((await res.json()) as { data: { today: string } }).data.today;
  };

  // @scenario api/endpoint: Day turns at UTC midnight
  it("turns at midnight UTC, not in the visitor's timezone", async () => {
    // 23:30 on 2026-11-16 in New York.
    expect(await todayAt("2026-11-17T04:30:00Z")).toBe("2026-11-17");
  });

  // @scenario api/schema: Evening in the Americas
  it("is already tomorrow on an evening in the Americas", async () => {
    // 21:00 on Oct 19 in New York.
    expect(await todayAt("2026-10-20T01:00:00Z")).toBe("2026-10-20");
  });
});

describe("the demo cookie", () => {
  // @scenario api/endpoint: Changed demo saved for a year
  it("keeps a changed demo for a year, scoped to the site over https", async () => {
    const res = await app.request(
      "https://linear-weather.example/graphql?demo=true",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          documentId: CURRENT_DOCUMENT_IDS.OverrideQuadrant,
          variables: { issueId: "demo-issue-avg-1", quadrant: "DROP" },
        }),
      },
      env,
    );
    const cookie = res.headers.getSetCookie().find((c) => c.startsWith("lw_demo="));
    expect(cookie).toMatch(/; Max-Age=31536000; Path=\/; HttpOnly; Secure; SameSite=Lax$/);
  });
});

describe("Linear's errors", () => {
  const SESSION = "test-session-cookie";
  const viewer = {
    id: "u",
    name: "Ada",
    avatarUrl: null,
    organization: { name: "Acme", urlKey: "acme" },
  };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** Linear answering each request by what it asks for. */
  function linearAnswers(answer: (query: string) => Response | Promise<Response>) {
    const graphqlCalls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const { query } = (await new Request(input, init).json()) as { query: string };
      graphqlCalls.push(query);
      return answer(query);
    });
    return graphqlCalls;
  }
  const isViewer = (query: string) => query.includes("viewer {\n    id");
  const rejected = () =>
    Response.json(
      {
        errors: [
          { message: "Authentication required", extensions: { code: "AUTHENTICATION_ERROR" } },
        ],
      },
      { status: 400 },
    );
  const rateLimited = () =>
    Response.json(
      { errors: [{ message: "Rate limit exceeded", extensions: { code: "RATELIMITED" } }] },
      { status: 400, headers: { "x-ratelimit-requests-reset": String(Date.now() + 60_000) } },
    );

  async function ask(source: string, headers: Record<string, string> = {}, bindings: Env = env) {
    const res = await app.request(
      "http://localhost/graphql",
      {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify({ query: source }),
      },
      bindings,
    );
    return (await res.json()) as {
      data: Record<string, unknown> | null;
      errors?: { message: string; path?: string[]; extensions?: { code?: string } }[];
    };
  }

  /** A signed-in browser's cookie, with its tokens stored as /auth/callback stores them. */
  async function signedIn(): Promise<string> {
    await env.SESSIONS.put(
      `session:${await sha256Base64url(SESSION)}`,
      JSON.stringify({ accessToken: "access", refreshToken: "refresh", expiresAt: null }),
    );
    return `lw_session=${SESSION}`;
  }

  // @scenario api/endpoint: Rejected token reported
  it("reports a rejected token on the field that needed Linear", async () => {
    linearAnswers((query) => (isViewer(query) ? Response.json({ data: { viewer } }) : rejected()));
    const body = await ask("{ teams { name } }", {}, { ...env, LINEAR_API_KEY: "lin_api_dev" });
    expect(body.errors).toMatchObject([
      {
        path: ["teams"],
        message: "Linear rejected the session; sign in again",
        extensions: { code: "UNAUTHENTICATED" },
      },
    ]);
  });

  // @scenario api/endpoint: Concurrent failures forget the session once
  it("forgets the session once when several Linear calls are rejected together", async () => {
    const cookie = await signedIn();
    const deleted = vi.spyOn(env.SESSIONS, "delete");
    const calls = linearAnswers(rejected);

    // `team(id:)` fetches the team's work alongside the team list, so Linear is asked (and
    // rejects the token) several times at once.
    const body = await ask('{ teams { name } team(id: "team-1") { name } }', { cookie });

    expect(calls.length).toBeGreaterThan(1);
    expect(deleted).toHaveBeenCalledTimes(1);
    expect(body.errors?.length).toBeGreaterThan(1);
    for (const error of body.errors ?? []) expect(error.extensions?.code).toBe("UNAUTHENTICATED");
    // The next request reads as signed out.
    const next = await ask("{ viewer { name } }", { cookie });
    expect(next.data).toEqual({ viewer: null });
  });

  // @scenario api/endpoint: Unexpected error hides its message
  it("hides an unexpected failure's message from the client", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    linearAnswers(() => {
      throw new Error("database timed out");
    });
    const body = await ask("{ teams { name } }", {}, { ...env, LINEAR_API_KEY: "lin_api_dev" });
    expect(body.errors?.[0]?.message).toBe("Unexpected error.");
    expect(JSON.stringify(body)).not.toContain("database timed out");
  });

  // @scenario api/endpoint: Rate limit kept out of the log
  it("logs an unexpected failure but not a spent rate limit", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    linearAnswers((query) => {
      if (isViewer(query)) throw new Error("database timed out");
      return rateLimited();
    });
    const body = await ask(
      "{ viewer { name } teams { name } }",
      {},
      { ...env, LINEAR_API_KEY: "lin_api_dev" },
    );
    expect(body.errors?.map((e) => e.extensions?.code).sort()).toEqual([
      "INTERNAL_SERVER_ERROR",
      "RATE_LIMITED",
    ]);
    const log = logged.mock.calls.map((args) => args.map(String).join(" ")).join("\n");
    expect(log).toContain("database timed out");
    expect(log).not.toMatch(/rate limit/i);
  });
});
