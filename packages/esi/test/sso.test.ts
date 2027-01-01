import { afterEach, beforeEach, expect, test, vi, type Mock } from "vitest";

import { Sso, SsoError } from "../src/index.js";

const sso = () => new Sso({ clientId: "client", redirectUri: "https://example.com/" });

/** An access token as EVE gives it; only the payload matters here. */
function accessToken(payload: object): string {
  return `header.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.signature`;
}

let fetch: Mock<typeof globalThis.fetch>;

beforeEach(() => {
  fetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal("fetch", fetch);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("the login URL asks for the scopes, with a PKCE challenge of the verifier", async () => {
  const { url, state, verifier } = await sso().authorize([
    "esi-skills.read_skills.v1",
    "esi-skills.read_skillqueue.v1",
  ]);

  const query = new URL(url).searchParams;
  expect(url).toMatch(/^https:\/\/login\.eveonline\.com\/v2\/oauth\/authorize\?/);
  expect(Object.fromEntries(query)).toMatchObject({
    response_type: "code",
    client_id: "client",
    redirect_uri: "https://example.com/",
    scope: "esi-skills.read_skills.v1 esi-skills.read_skillqueue.v1",
    code_challenge_method: "S256",
    state,
  });
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  expect(query.get("code_challenge")).toBe(Buffer.from(digest).toString("base64url"));
});

test("a login trades the code for the character and its tokens", async () => {
  const token = accessToken({
    sub: "CHARACTER:EVE:90000001",
    name: "Pilot Ünïcode",
    scp: ["esi-skills.read_skills.v1", "esi-fittings.read_fittings.v1"],
  });
  fetch.mockResolvedValue(Response.json({ access_token: token, refresh_token: "refresh" }));

  const login = await sso().login("code", "verifier");

  expect(login).toEqual({
    characterId: 90000001,
    name: "Pilot Ünïcode",
    scopes: ["esi-skills.read_skills.v1", "esi-fittings.read_fittings.v1"],
    accessToken: token,
    refreshToken: "refresh",
  });
  const [url, init] = fetch.mock.calls[0]!;
  expect(url).toBe("https://login.eveonline.com/v2/oauth/token");
  expect(init!.headers).toEqual({ "Content-Type": "application/x-www-form-urlencoded" });
  expect(typeof init!.body).toBe("string");
  expect(Object.fromEntries(new URLSearchParams(init!.body as string))).toEqual({
    grant_type: "authorization_code",
    code: "code",
    code_verifier: "verifier",
    client_id: "client",
  });
});

test("a single scope comes as a string", async () => {
  const token = accessToken({ sub: "CHARACTER:EVE:90000001", name: "Pilot", scp: "esi-skills.read_skills.v1" });
  fetch.mockResolvedValue(Response.json({ access_token: token, refresh_token: "refresh" }));

  const login = await sso().refresh("refresh");

  expect(login.scopes).toEqual(["esi-skills.read_skills.v1"]);
});

test("a refresh token EVE no longer accepts throws its OAuth error", async () => {
  fetch.mockResolvedValue(Response.json({ error: "invalid_grant", error_description: "Invalid" }, { status: 400 }));

  const error = await sso()
    .refresh("refresh")
    .catch((caught: unknown) => caught);

  expect(error).toBeInstanceOf(SsoError);
  expect(error).toMatchObject({ status: 400, error: "invalid_grant", message: "EVE SSO: Invalid (HTTP 400)" });
});

test("a revoke makes the refresh token invalid", async () => {
  fetch.mockResolvedValue(new Response(null, { status: 200 }));

  await sso().revoke("refresh");

  const [url, init] = fetch.mock.calls[0]!;
  expect(url).toBe("https://login.eveonline.com/v2/oauth/revoke");
  expect(init!.headers).toEqual({ "Content-Type": "application/x-www-form-urlencoded" });
  expect(typeof init!.body).toBe("string");
  expect(Object.fromEntries(new URLSearchParams(init!.body as string))).toEqual({
    token_type_hint: "refresh_token",
    token: "refresh",
    client_id: "client",
  });
});

test("token and revoke requests abort on timeout and clear their timers on settle", async () => {
  vi.useFakeTimers();
  const hang = () => {
    let signal: AbortSignal | undefined;
    fetch.mockImplementationOnce(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          signal = init?.signal ?? undefined;
          signal?.addEventListener("abort", () => reject(signal?.reason));
        }),
    );
    return () => signal;
  };

  const tokenSignal = hang();
  const loginPending = sso()
    .login("code", "verifier")
    .catch((caught: unknown) => caught);
  await vi.advanceTimersByTimeAsync(9_999);
  expect(tokenSignal()?.aborted).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(tokenSignal()?.aborted).toBe(true);
  expect(await loginPending).toMatchObject({ name: "TimeoutError" });
  expect(vi.getTimerCount()).toBe(0);

  const revokeSignal = hang();
  const revokePending = sso()
    .revoke("refresh")
    .catch((caught: unknown) => caught);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(revokeSignal()?.aborted).toBe(true);
  expect(await revokePending).toMatchObject({ name: "TimeoutError" });
  expect(vi.getTimerCount()).toBe(0);

  fetch.mockResolvedValueOnce(new Response(null, { status: 200 }));
  await sso().revoke("refresh");
  expect(vi.getTimerCount()).toBe(0);
});
