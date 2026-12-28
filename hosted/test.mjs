import { hostedConfig, serviceHeaders } from "./config.mjs";
// Supabase HTTP contract fixture. All board operations use the actual local MCP.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import handler from "../api/cloud.mjs";
const host = "https://example.supabase.co";
const origin = "https://example.org";
Object.assign(process.env, {
  SUPABASE_URL: host,
  SUPABASE_PUBLISHABLE_KEY: "fixture",
  SUPABASE_SECRET_KEY: "server-fixture",
  SITE_ORIGIN: origin,
});
const integration = hostedConfig({
  NEXT_PUBLIC_SUPABASE_URL: host + "/",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
  SUPABASE_SERVICE_ROLE_KEY: "eyJfixture",
});
assert.equal(integration.enabled, true);
assert.equal(integration.url, host);
assert.equal(
  serviceHeaders(integration.secret).Authorization,
  "Bearer eyJfixture",
);
assert.equal(serviceHeaders("sb_secret_fixture").Authorization, undefined);
assert.equal(
  hostedConfig({ SUPABASE_URL: host, SUPABASE_PUBLISHABLE_KEY: "anon" })
    .enabled,
  false,
);
const users = new Map(),
  rows = [],
  demoRows = [],
  objects = new Map();
let verdict = 200;
globalThis.fetch = async (url, { headers, body, method = "GET" }) => {
  const { origin: base, pathname, searchParams: q } = new URL(url);
  assert.equal(base, host);
  const auth = pathname.startsWith("/auth/");
  assert.equal(headers.apikey, auth ? "fixture" : "server-fixture");
  if (pathname === "/rest/v1/rpc/eventsync_guard") {
    const input = JSON.parse(body);
    for (const b of input.buckets) assert.match(b.key, /^[a-f0-9]{64}$/);
    return Response.json(verdict);
  }
  if (pathname === "/auth/v1/recover") {
    assert.equal(q.get("redirect_to"), origin + "/workspace");
    return Response.json({});
  }
  if (pathname === "/auth/v1/signup")
    assert.equal(q.get("redirect_to"), origin + "/workspace");
  if (auth) {
    if (pathname.endsWith("/user"))
      return Response.json(users.get(headers.Authorization) || null);
    if (pathname.endsWith("/logout")) {
      users.delete(headers.Authorization);
      return new Response(null, { status: 204 });
    }
    const { email } = JSON.parse(body);
    if (pathname.endsWith("/signup") && email === "pending@example.org")
      return Response.json({ id: randomUUID() });
    if (pathname.endsWith("/resend")) {
      assert.deepEqual(JSON.parse(body), { type: "signup", email });
      return Response.json({});
    }
    if (pathname.endsWith("/verify")) {
      assert.equal(JSON.parse(body).type, "signup");
      if (JSON.parse(body).token !== "012345")
        return Response.json({}, { status: 403 });
    }
    const token =
      "t." +
      Buffer.from(
        JSON.stringify({
          session_id: randomUUID(),
          amr: [{ method: pathname.endsWith("/verify") ? "otp" : "password" }],
          exp: Math.floor(Date.now() / 1000) + 3600,
        }),
      ).toString("base64url") +
      "." +
      randomUUID();
    const user = {
      email,
      id: randomUUID(),
      email_confirmed_at:
        email === "unconfirmed@example.org" ? null : new Date().toISOString(),
    };
    users.set("Bearer " + token, user);
    return Response.json({ user, access_token: token, expires_in: 3600 });
  }
  if (pathname.startsWith("/storage/")) {
    if (method === "POST") objects.set(pathname, body);
    if (method === "DELETE") objects.delete(pathname);
    return new Response(objects.get(pathname));
  }
  const table = pathname === "/rest/v1/eventsync_demos" ? demoRows : rows;
  if (table === rows) assert.equal(pathname, "/rest/v1/eventsync_boards");
  if (method === "DELETE") return new Response(null, { status: 204 });
  if (method === "POST") {
    table.push(JSON.parse(body));
    return Response.json([{}]);
  }
  const found = table.filter((row) =>
    ["id", "owner", "revision", "slot", "live_hash"].every(
      (k) => !q.has(k) || q.get(k) === "eq." + row[k],
    ),
  );
  if (method === "PATCH")
    found.forEach((row) => Object.assign(row, JSON.parse(body)));
  return Response.json(
    found.map((row) =>
      Object.fromEntries(
        q
          .get("select")
          ?.split(",")
          .map((k) => [k, row[k]]) || [],
      ),
    ),
  );
};
async function run(op, cookie = "", event, body, status = 200, overrides = {}) {
  const req = {
    method: body ? "POST" : "GET",
    query: { op, ...(typeof event === "object" ? event : { event }) },
    body,
    headers: {
      origin,
      cookie,
      "content-type": "application/json",
      ...overrides,
    },
  };
  const headers = {};
  let result;
  const res = {
    statusCode: 200,
    setHeader: (k, v) => (headers[k] = v),
    end: (v) => (result = Buffer.isBuffer(v) ? v : JSON.parse(v)),
  };
  await handler(req, res);
  assert.equal(res.statusCode, status, JSON.stringify(result)?.slice(0, 130));
  assert.equal(headers["Cache-Control"], "private, no-store");
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
  if (status >= 400) {
    assert.ok(result.error && !result.stack);
    if (headers["Set-Cookie"])
      assert.match(headers["Set-Cookie"], /Max-Age=0$/);
  }
  if (headers["Set-Cookie"]?.startsWith("__Host-es-demo="))
    return { ...result, cookie: headers["Set-Cookie"].split(";")[0] };
  return headers["Set-Cookie"] || result;
}
const signup = (name) =>
  run("account/register", "", null, {
    username: name + "@example.org",
    password: randomUUID(),
  });
const pending = { username: "pending@example.org" };
const credentials = { ...pending, password: randomUUID() };
for (const header of [
  { origin: "https://other.example" },
  { origin: undefined },
  { "content-type": "text/plain" },
])
  await run("account/login", "", null, credentials, 403, header);
await run(
  "account/register",
  "",
  null,
  { ...credentials, password: "X".repeat(4097) },
  413,
);
await run(
  "account/login",
  "",
  null,
  { ...credentials, username: "unconfirmed@example.org" },
  401,
);
await run(
  "account/verify",
  "",
  null,
  { ...pending, code: "012345", type: "recovery" },
  400,
);
assert.deepEqual(await signup("pending"), { confirmation: true });
assert.deepEqual(await run("account/resend", "", null, pending), {
  confirmation: true,
});
await run("account/resend", "", null, pending, 429);
for (const code of ["abc", "111111"])
  assert.ok(
    (await run("account/verify", "", null, { ...pending, code }, 400)).error,
  );
const verified = await run("account/verify", "", null, {
  ...pending,
  code: "012345",
});
assert.match(verified, /Secure; HttpOnly; SameSite=Strict/);
assert.equal((await run("account", verified)).username, pending.username);
await run("account/recover", "", null, pending);
verdict = 429;
await run("account/recover", "", null, pending, 429);
verdict = 401;
await run("events", verified, null, null, 401);
verdict = 200;
const resetCookie = await run("account/verify", "", null, {
  ...pending,
  code: "012345",
});
const resetBody = {
  access: resetCookie.split(";")[0].split("=")[1],
  password: randomUUID(),
};
await run("account/reset", "", null, resetBody);
await run("account/reset", "", null, resetBody, 401);
assert.match(await run("account/logout", verified, null, {}), /Max-Age=0$/);
await run("events", verified, null, null, 401);
const owner = await signup("one"),
  other = await signup("two");
assert.match(owner, /Secure; HttpOnly; SameSite=Strict/);
const details = { venue: "North Lawn", date: "2027-10-24", time: "18:00" };
const profile = {
  name: "Test festival",
  organizer: "Student union",
  description: "",
  contact: "",
};
const poster = "UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA";
const { id, revision } = await run("events", owner, null, {
  action: "create",
  id: "00000000",
  revision: 1,
  details,
  profile,
  poster,
  samples: details,
});
assert.deepEqual(await run("events", other), []);
await run("board", other, id, null, 404);
await run("poster", other, id, null, 404);
await run("board", "", id, null, 401);
assert.equal((await run("poster", owner, id)).toString("base64"), poster);
const update = {
  id,
  revision,
  action: "manage",
  profile,
  details: { ...details, venue: "Central Arena" },
};
await run("board", other, id, update, 404);
await run("history", other, id, null, 404);
await run("current", other, id, null, 404);
const originalPoster = rows[0].poster;
rows[0].poster = rows[0].owner + "/../other.webp";
await run("poster", owner, id, null, 404);
rows[0].poster = originalPoster;
const current = await run("board", owner, id, update);
await run("board", owner, id, update, 409);
await run("board", owner, id, {
  id,
  revision: current.revision,
  action: "check",
  index: 2,
  samples: details,
});
const again = await run("board", owner, id);
assert.equal(again.approved.venue, "Central Arena");
assert.equal(again.cards[2].venue, "North Lawn");
assert.equal(again.events.length, 4);
await run("account/verify", "", null, { ...pending, code: "111111" }, 400);
await run("account/verify", "", null, { ...pending, code: "111111" }, 429);
process.stdout.write(
  "PASS simulated Supabase HTTP, owner isolation, private poster, stale write, real MCP fresh reads and late invitation\n",
);
const pulse = await run("board");
assert.ok(pulse.cookie && pulse.cards.length === 4);
const action = (b, action, values = {}) => ({
  action,
  id: b.id,
  revision: b.revision,
  ...values,
});
const judge = await run(
  "board",
  pulse.cookie,
  null,
  action(pulse, "judge", { scenario: "date" }),
);
const scope = { judge: judge.id };
await run("board", "__Host-es-demo=" + "1".repeat(48), scope, null, 410);
const moved = await run(
  "board",
  pulse.cookie,
  scope,
  action(judge, "approve", {
    details: { ...judge.approved, date: "2026-10-31" },
  }),
);
const fixed = await run("board", pulse.cookie, scope, action(moved, "all"));
const late = await run("board", pulse.cookie, scope, action(fixed, "late"));
assert.equal(late.approved.date, "2026-10-31");
assert.equal(late.cards[2].date, "2026-10-24");
assert.equal(
  (await run("board", pulse.cookie, scope, action(late, "proof"))).match,
  true,
);
assert.equal((await run("board", pulse.cookie)).id, pulse.id);
assert.notEqual(
  (await run("board", pulse.cookie, null, action(pulse, "reset"))).id,
  pulse.id,
);
assert.ok((await run("workspace", pulse.cookie, "tech")).fingerprint);
await run("board", other, id, action(again, "share"), 404);
const shared = await run("board", owner, id, action(again, "share"));
const link = shared.events.at(-1).link;
const attendee = await run("live", "", { link });
assert.deepEqual(Object.keys(attendee).sort(), [
  "approved",
  "approvedAt",
  "name",
  "verifiedAt",
]);
assert.equal(
  (await run("live", "", { link, format: "png" })).subarray(1, 4).toString(),
  "PNG",
);
const changed = await run(
  "board",
  owner,
  id,
  action(shared, "manage", { profile, details }),
);
assert.equal((await run("live", "", { link })).approved.venue, details.venue);
const revoked = await run("board", owner, id, action(changed, "unshare"));
await run("live", "", { link }, null, 404);
const archived = await run("board", owner, id, action(revoked, "archive"));
await run("board", owner, id, action(archived, "share"), 400);
assert.equal(
  (await run("board", owner, id, action(archived, "restore"))).archived,
  false,
);
process.stdout.write(
  "PASS isolated demos, reset, ID-only proof, live QR, revocation and archive\n",
);
