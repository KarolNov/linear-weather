import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "./index";
import { CURRENT_DOCUMENT_IDS } from "./trusted-documents";

const ORIGIN = "http://localhost:5173";
const VIEWER = {
  id: "user-1",
  name: "Ada Lovelace",
  avatarUrl: null,
  organization: { name: "Analytical Engines", urlKey: "ae" },
};

// Stands in for linear.app: records what we sent and answers like Linear does.
let linear: ReturnType<typeof fakeLinear>;

function fakeLinear() {
  const calls: { url: string; headers: Headers; body: string }[] = [];
  const validTokens = new Set<string>();
  let issued = 0;
  const fake = {
    fetchMock: vi.fn<typeof fetch>(),
    calls,
    expiresIn: 86399,
    withRefreshToken: true,
  };
  const issue = () => {
    issued += 1;
    validTokens.add(`access-${issued}`);
    return Response.json({
      access_token: `access-${issued}`,
      ...(fake.withRefreshToken ? { refresh_token: `refresh-${issued}` } : {}),
      token_type: "Bearer",
      expires_in: fake.expiresIn,
      scope: "read,write",
    });
  };

  fake.fetchMock.mockImplementation(async (input, init) => {
    const request = new Request(input, init);
    const body = new TextDecoder().decode(await request.arrayBuffer());
    calls.push({ url: request.url, headers: request.headers, body });
    const form = new URLSearchParams(body);

    switch (request.url) {
      case "https://api.linear.app/oauth/token":
        if (form.get("grant_type") === "authorization_code" && form.get("code") === "good-code") {
          return issue();
        }
        if (
          form.get("grant_type") === "refresh_token" &&
          form.get("refresh_token") === "refresh-1"
        ) {
          return issue();
        }
        return Response.json({ error: "invalid_grant" }, { status: 400 });
      case "https://api.linear.app/oauth/revoke":
        validTokens.delete(form.get("token") ?? "");
        return new Response(null, { status: 200 });
      case "https://api.linear.app/graphql": {
        const auth = request.headers.get("authorization") ?? "";
        const ok = validTokens.has(auth.replace(/^Bearer /, "")) || auth === "lin_api_dev";
        if (!ok) {
          return Response.json(
            {
              errors: [
                {
                  message: "Authentication required",
                  extensions: { code: "AUTHENTICATION_ERROR" },
                },
              ],
            },
            { status: 400 },
          );
        }
        return Response.json({ data: { viewer: VIEWER } });
      }
    }
    throw new Error(`Unexpected fetch to ${request.url}`);
  });

  return fake;
}

beforeEach(() => {
  linear = fakeLinear();
  vi.spyOn(globalThis, "fetch").mockImplementation(linear.fetchMock);
});

afterEach(() => {
  vi.restoreAllMocks();
});

function cookiesFrom(res: Response): string {
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
}

async function startLogin() {
  const res = await app.request(`${ORIGIN}/auth/login`, {}, env);
  const location = new URL(res.headers.get("location") ?? "");
  return { res, location, cookie: cookiesFrom(res), state: location.searchParams.get("state") };
}

async function signIn(): Promise<string> {
  const { cookie, state } = await startLogin();
  const res = await app.request(
    `${ORIGIN}/auth/callback?code=good-code&state=${state}`,
    { headers: { cookie } },
    env,
  );
  expect(res.status).toBe(302);
  return cookiesFrom(res)
    .split("; ")
    .filter((c) => c.startsWith("lw_session="))
    .join("; ");
}

async function viewer(cookie?: string, bindings: Env = env) {
  const res = await app.request(
    `${ORIGIN}/graphql`,
    {
      method: "POST",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify({ query: "{ viewer { name organization { name } } }" }),
    },
    bindings,
  );
  return ((await res.json()) as { data: { viewer: unknown } }).data.viewer;
}

describe("/auth/login", () => {
  // @scenario api/sign-in: Redirect to Linear's consent screen
  it("redirects to Linear's consent screen with PKCE and state", async () => {
    const { res, location, cookie } = await startLogin();

    expect(res.status).toBe(302);
    expect(location.origin + location.pathname).toBe("https://linear.app/oauth/authorize");
    expect(Object.fromEntries(location.searchParams)).toMatchObject({
      client_id: "test-client-id",
      redirect_uri: `${ORIGIN}/auth/callback`,
      response_type: "code",
      scope: "read,write",
      code_challenge_method: "S256",
      actor: "user",
    });
    expect(location.searchParams.get("code_challenge")).toMatch(/^[\w-]{43}$/);
    expect(cookie).toContain(`lw_oauth=${location.searchParams.get("state")}.`);
  });
});

describe("/auth/callback", () => {
  // @scenario api/sign-in: Code exchanged, user signed in
  it("exchanges the code and signs the user in", async () => {
    const { cookie, state } = await startLogin();
    const verifier = cookie.split(".")[1];

    const res = await app.request(
      `${ORIGIN}/auth/callback?code=good-code&state=${state}`,
      { headers: { cookie } },
      env,
    );

    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/");
    const setCookie = res.headers.getSetCookie().join("\n");
    expect(setCookie).toMatch(/lw_session=[\w-]+; Max-Age=\d+; Path=\/; HttpOnly; SameSite=Lax/);

    const tokenRequest = new URLSearchParams(linear.calls[0]?.body);
    expect(Object.fromEntries(tokenRequest)).toEqual({
      grant_type: "authorization_code",
      code: "good-code",
      code_verifier: verifier,
      redirect_uri: `${ORIGIN}/auth/callback`,
      client_id: "test-client-id",
      client_secret: "test-client-secret",
    });
  });

  // @scenario api/sign-in: Second sign-in in the same browser
  it("revokes the session this browser had before signing in again", async () => {
    const first = await signIn();
    const { cookie, state } = await startLogin();
    await app.request(
      `${ORIGIN}/auth/callback?code=good-code&state=${state}`,
      { headers: { cookie: `${cookie}; ${first}` } },
      env,
    );
    const revoked = linear.calls
      .filter((c) => c.url.endsWith("/oauth/revoke"))
      .map((c) => new URLSearchParams(c.body).get("token"));
    expect(revoked.sort()).toEqual(["access-1", "refresh-1"]);
    expect(await viewer(first)).toBeNull();
  });

  // @scenario api/sign-in: Forged state
  it("rejects a state that doesn't match the one we issued", async () => {
    const { cookie } = await startLogin();
    const res = await app.request(
      `${ORIGIN}/auth/callback?code=good-code&state=forged`,
      { headers: { cookie } },
      env,
    );
    expect(res.status).toBe(400);
    expect(linear.calls).toHaveLength(0);
  });

  // @scenario api/sign-in: Pending-login cookie gone
  it("rejects a callback without the pending-login cookie", async () => {
    const { state } = await startLogin();
    const res = await app.request(`${ORIGIN}/auth/callback?code=good-code&state=${state}`, {}, env);
    expect(res.status).toBe(400);
  });

  // @scenario api/sign-in: User declines on Linear
  it("sends the user home with the error when they decline", async () => {
    const res = await app.request(`${ORIGIN}/auth/callback?error=access_denied`, {}, env);
    expect(res.headers.get("location")).toBe("/?auth_error=access_denied");
  });

  // @scenario api/sign-in: Linear rejects the code
  it("reports a failed token exchange", async () => {
    const { cookie, state } = await startLogin();
    const res = await app.request(
      `${ORIGIN}/auth/callback?code=bad-code&state=${state}`,
      { headers: { cookie } },
      env,
    );
    expect(res.headers.get("location")).toBe("/?auth_error=token_exchange_failed");
    expect(res.headers.getSetCookie().join()).not.toContain("lw_session=");
  });
});

describe("viewer", () => {
  it("is null when signed out", async () => {
    expect(await viewer()).toBeNull();
  });

  // @scenario api/sign-in: Requests act as the signed-in user
  it("is the Linear user, fetched with their own token", async () => {
    const cookie = await signIn();
    expect(await viewer(cookie)).toEqual({
      name: "Ada Lovelace",
      organization: { name: "Analytical Engines" },
    });
    expect(linear.calls.at(-1)?.headers.get("authorization")).toBe("Bearer access-1");
  });

  // @scenario api/schema: Revoked token reads as signed out
  it("is null once the user revokes access in Linear", async () => {
    const cookie = await signIn();
    linear = fakeLinear(); // forgets every issued token
    vi.mocked(fetch).mockImplementation(linear.fetchMock);
    expect(await viewer(cookie)).toBeNull();
  });

  // @scenario api/sign-in: Access token about to expire
  it("refreshes an access token that is about to expire", async () => {
    linear.expiresIn = 60; // inside the refresh margin
    const cookie = await signIn();

    expect(await viewer(cookie)).not.toBeNull();

    const refresh = new URLSearchParams(linear.calls.at(-2)?.body);
    expect(refresh.get("grant_type")).toBe("refresh_token");
    expect(refresh.get("refresh_token")).toBe("refresh-1");
    expect(linear.calls.at(-1)?.headers.get("authorization")).toBe("Bearer access-2");
  });

  // @scenario api/sign-in: Refresh answer without a refresh token
  it("keeps the refresh token when a refresh response omits it", async () => {
    linear.expiresIn = 60;
    const cookie = await signIn();
    linear.fetchMock.mockImplementationOnce(async () =>
      Response.json({ access_token: "access-1", expires_in: 60 }),
    );
    await viewer(cookie);
    await viewer(cookie);
    const refreshes = linear.calls
      .filter((c) => new URLSearchParams(c.body).get("grant_type") === "refresh_token")
      .map((c) => new URLSearchParams(c.body).get("refresh_token"));
    // The first refresh hit the one-off mock above; the second must reuse the kept token.
    expect(refreshes).toEqual(["refresh-1"]);
  });

  // @scenario api/sign-in: Linear rejects the refresh token
  it("signs out for good when Linear rejects the refresh token", async () => {
    linear.expiresIn = 60;
    const cookie = await signIn();
    linear.fetchMock.mockImplementationOnce(async (input, init) => {
      const request = new Request(input, init);
      const body = new TextDecoder().decode(await request.arrayBuffer());
      linear.calls.push({ url: request.url, headers: request.headers, body });
      return Response.json({ error: "invalid_grant" }, { status: 400 });
    });

    expect(await viewer(cookie)).toBeNull();
    const callsAfterFirst = linear.calls.length;
    expect(await viewer(cookie)).toBeNull();
    expect(linear.calls).toHaveLength(callsAfterFirst);
    expect(linear.calls.filter((c) => c.url.endsWith("/graphql"))).toHaveLength(0);
  });

  // @scenario api/sign-in: Linear unreachable during refresh
  it("keeps the session for a retry when the refresh call fails with a 503", async () => {
    linear.expiresIn = 60;
    const cookie = await signIn();
    linear.fetchMock.mockImplementationOnce(async (input, init) => {
      const request = new Request(input, init);
      const body = new TextDecoder().decode(await request.arrayBuffer());
      linear.calls.push({ url: request.url, headers: request.headers, body });
      return new Response("Service Unavailable", { status: 503 });
    });

    const failed = await app.request(
      `${ORIGIN}/graphql`,
      {
        method: "POST",
        headers: { "content-type": "application/json", cookie },
        body: JSON.stringify({ query: "{ viewer { name } }" }),
      },
      env,
    );
    const body = (await failed.json()) as { data?: { viewer: unknown }; errors?: unknown[] };
    expect(body.errors).toBeDefined();
    expect(body.data?.viewer ?? null).toBeNull();

    // The next request asks Linear to refresh the same session again, and this time it works.
    expect(await viewer(cookie)).not.toBeNull();
    const refreshes = linear.calls
      .filter((c) => new URLSearchParams(c.body).get("grant_type") === "refresh_token")
      .map((c) => new URLSearchParams(c.body).get("refresh_token"));
    expect(refreshes).toEqual(["refresh-1", "refresh-1"]);
  });

  // @scenario api/sign-in: Expiring with no refresh token
  it("forgets a session that is about to expire and has no refresh token", async () => {
    linear.expiresIn = 120;
    linear.withRefreshToken = false;
    const cookie = await signIn();
    const callsAfterSignIn = linear.calls.length;

    expect(await viewer(cookie)).toBeNull();
    expect(await viewer(cookie)).toBeNull();
    // Neither request asked Linear anything: the session was gone.
    expect(linear.calls).toHaveLength(callsAfterSignIn);
  });

  // @scenario api/sign-in: Session cookie does not slide
  it("sets the session cookie's 30-day lifetime once, at sign-in", async () => {
    const { cookie, state } = await startLogin();
    const signedIn = await app.request(
      `${ORIGIN}/auth/callback?code=good-code&state=${state}`,
      { headers: { cookie } },
      env,
    );
    const session = signedIn.headers.getSetCookie().find((c) => c.startsWith("lw_session="));
    expect(session).toContain(`Max-Age=${30 * 24 * 60 * 60}`);

    // Using the app, even through a token refresh, never re-sets the cookie, so the browser
    // drops it 30 days after sign-in however often it was used.
    linear.expiresIn = 60;
    const sessionCookie = cookiesFrom(signedIn)
      .split("; ")
      .filter((c) => c.startsWith("lw_session="))
      .join("; ");
    for (let i = 0; i < 2; i++) {
      const res = await app.request(
        `${ORIGIN}/graphql`,
        {
          method: "POST",
          headers: { "content-type": "application/json", cookie: sessionCookie },
          body: JSON.stringify({ query: "{ viewer { name } }" }),
        },
        env,
      );
      expect(res.headers.getSetCookie().join()).not.toContain("lw_session=");
    }
  });

  // @scenario api/sign-in: Session wins over the dev key
  it("uses the signed-in user's token over the dev API key", async () => {
    const cookie = await signIn();
    const devEnv = { ...env, LINEAR_API_KEY: "lin_api_dev" };
    expect(await viewer(cookie, devEnv)).not.toBeNull();
    expect(linear.calls.at(-1)?.headers.get("authorization")).toBe("Bearer access-1");
  });

  it("forgets the session once Linear rejects its token", async () => {
    const cookie = await signIn();
    linear = fakeLinear();
    vi.mocked(fetch).mockImplementation(linear.fetchMock);
    await viewer(cookie);
    await viewer(cookie);
    expect(linear.calls.filter((c) => c.url.endsWith("/graphql"))).toHaveLength(1);
  });

  // @scenario api/sign-in: Dev key when run locally
  it("falls back to the dev API key on localhost", async () => {
    const devEnv = { ...env, LINEAR_API_KEY: "lin_api_dev" };
    expect(await viewer(undefined, devEnv)).not.toBeNull();
    expect(linear.calls.at(-1)?.headers.get("authorization")).toBe("lin_api_dev");
  });

  // @scenario api/sign-in: Dev key ignored when deployed
  it("ignores the dev API key anywhere but localhost", async () => {
    const res = await app.request(
      "https://weather.example.com/graphql",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        // Off localhost only the board's own operations run.
        body: JSON.stringify({
          documentId: CURRENT_DOCUMENT_IDS.Board,
          variables: { teamId: null },
        }),
      },
      { ...env, LINEAR_API_KEY: "lin_api_dev" },
    );
    const { data } = (await res.json()) as { data: { viewer: unknown } };
    expect(data.viewer).toBeNull();
    expect(linear.calls).toHaveLength(0);
  });

  it("serves the demo workspace for ?demo=true, signed in or not", async () => {
    const cookie = await signIn();
    for (const session of [undefined, cookie]) {
      const res = await app.request(
        `${ORIGIN}/graphql?demo=true`,
        {
          method: "POST",
          headers: { "content-type": "application/json", ...(session ? { cookie: session } : {}) },
          body: JSON.stringify({ query: "{ viewer { name organization { name } } }" }),
        },
        env,
      );
      expect(await res.json()).toEqual({
        data: { viewer: { name: "Nick Fury", organization: { name: "S.H.I.E.L.D." } } },
      });
    }
    expect(linear.calls.filter((c) => c.url.endsWith("/graphql"))).toHaveLength(0);
  });
});

describe("/auth/logout", () => {
  // @scenario api/sign-in: Sign out revokes both tokens
  it("revokes the tokens and ends the session", async () => {
    const cookie = await signIn();

    const res = await app.request(
      `${ORIGIN}/auth/logout`,
      { method: "POST", headers: { cookie } },
      env,
    );

    expect(res.status).toBe(303);
    expect(res.headers.getSetCookie().join()).toMatch(/lw_session=;.*Max-Age=0/);
    const revoked = linear.calls
      .filter((c) => c.url.endsWith("/oauth/revoke"))
      .map((c) => new URLSearchParams(c.body).get("token"));
    expect(revoked.sort()).toEqual(["access-1", "refresh-1"]);
    for (const call of linear.calls.filter((c) => c.url.endsWith("/oauth/revoke"))) {
      expect(new URLSearchParams(call.body).get("client_secret")).toBe("test-client-secret");
    }
    expect(await viewer(cookie)).toBeNull();
  });

  // @scenario api/sign-in: Revocation fails
  it("still signs out when Linear's revoke endpoint is down", async () => {
    const cookie = await signIn();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const answer = linear.fetchMock.getMockImplementation() as typeof fetch;
    linear.fetchMock.mockImplementation(async (input, init) => {
      if (new Request(input, init).url.endsWith("/oauth/revoke")) {
        throw new TypeError("fetch failed");
      }
      return answer(input, init);
    });

    const res = await app.request(
      `${ORIGIN}/auth/logout`,
      { method: "POST", headers: { cookie } },
      env,
    );

    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/");
    expect(res.headers.getSetCookie().join()).toMatch(/lw_session=;.*Max-Age=0/);
    expect(await viewer(cookie)).toBeNull();
  });

  // @scenario api/sign-in: Logout by GET
  it("is not reachable with GET", async () => {
    const res = await app.request(`${ORIGIN}/auth/logout`, {}, env);
    expect(res.status).toBe(404);
  });
});
