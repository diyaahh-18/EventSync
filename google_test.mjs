// No Google accounts or network. Only this test process supplies a temporary JWKS.
import assert from "node:assert/strict";
import { ServerResponse, IncomingMessage } from "node:http";
import { Readable } from "node:stream";
import { SignJWT, generateKeyPair, exportJWK } from "jose";
import { randomUUID } from "node:crypto";
const clientId = "123456789-test.apps.googleusercontent.com";
Object.assign(process.env, {
  GOOGLE_CLIENT_ID: clientId,
  NODE_ENV: "development",
});
const { account, identity } = await import("./accounts.mjs");
const { headers } = await import("./security.mjs");
for (const url of [
  "/",
  "/checker",
  "/organizer",
  "/live/pulse",
  "/privacy",
  "/api/account",
]) {
  const isDashboard = ["/checker", "/organizer"].includes(url);
  const response = new ServerResponse(new IncomingMessage());
  headers({ url, headers: {} }, response);
  const values = new Headers(response.getHeaders());
  assert.equal(
    values
      .get("content-security-policy")
      .includes("https://accounts.google.com/gsi/client"),
    isDashboard,
  );
  const policy = values.get("content-security-policy");
  assert.equal(policy.includes("style-src-attr 'unsafe-hashes'"), isDashboard);
  assert.equal(policy.includes("gsi/style 'sha256-"), isDashboard);
  assert.ok(!policy.includes("'unsafe-inline'"));
  assert.equal(
    values.get("referrer-policy"),
    isDashboard ? "strict-origin" : "no-referrer",
  );
}
const { publicKey, privateKey } = await generateKeyPair("RS256");
const jwk = { ...(await exportJWK(publicKey)), kid: "test", alg: "RS256" };
globalThis.fetch = async (url) => {
  assert.equal(url, "https://www.googleapis.com/oauth2/v3/certs");
  return Response.json({ keys: [jwk] });
};
const ip = randomUUID();
async function call(route, body, cookie = "") {
  const req = Readable.from([Buffer.from(JSON.stringify(body))]);
  req.headers = { "content-type": "application/json", cookie };
  req.method = "POST";
  req.socket = { remoteAddress: ip };
  const cookies = [];
  const res = {
    appendHeader(name, header) {
      assert.equal(name, "Set-Cookie");
      assert.match(header, /HttpOnly; SameSite=Strict/);
      cookies.push(header.split(";")[0]);
    },
  };
  const result = await account(req, res, "/api/account/" + route);
  return { result, cookie: cookies.at(-1) };
}
async function signin(overrides = {}, key = privateKey) {
  const { result, cookie } = await call("google/start", {});
  assert.equal(result.clientId, clientId);
  const credential = await new SignJWT({
    iss: "https://accounts.google.com",
    sub: "sample-subject",
    nonce: result.nonce,
    aud: clientId,
    email: "synthetic@example.org",
    email_verified: true,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 600,
    ...overrides,
  })
    .setProtectedHeader({ alg: "RS256", kid: "test" })
    .sign(key);
  return () => call("google", { credential }, cookie);
}
const session = ({ cookie }) => identity({ headers: { cookie } });
const authenticate = await signin();
const first = await authenticate();
assert.equal(first.result.username, "synthetic@example.org");
const owner = session(first);
assert.ok(owner.id.startsWith("google:"));
assert.ok(!owner.username.includes("@"));
await assert.rejects(authenticate, { status: 401 });
await call("logout", {}, first.cookie);
assert.equal(session(first), null);
const returning = await (await signin({ email: "changed@example.org" }))();
assert.equal(session(returning).id, owner.id);
const other = await (await signin({ sub: "different-subject" }))();
assert.notEqual(session(other).id, owner.id);
for (const overrides of [
  { nonce: "wrong" },
  { aud: "other" },
  { iss: "https://example.org" },
  { azp: "other" },
  { exp: 1 },
  { email_verified: false },
])
  await assert.rejects(await signin(overrides), { status: 401 });
await assert.rejects(
  await signin({}, (await generateKeyPair("RS256")).privateKey),
  { status: 401 },
);
await assert.rejects(call("google", { credential: "missing-cookie" }), {
  status: 401,
});
process.stdout.write(
  "PASS Google session, ownership, sign-out, replay and invalid token rejection\n",
);
