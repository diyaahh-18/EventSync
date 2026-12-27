import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { once } from "node:events";
const origin = "https://eventsync.example",
  password = randomBytes(32).toString("hex");
const env = {
  ...process.env,
  DATA_DIR: await mkdtemp(path.join(tmpdir(), "eventsync-")),
  PORT: "4196",
  NODE_ENV: "production",
  HOST: "127.0.0.1",
  CONTACT_EMAIL: "contact@example.org",
  PUBLIC_ORIGIN: origin,
  ORGANIZER_PASSWORD: password,
};
const server = spawn(process.execPath, ["server.mjs"], {
  env,
  stdio: ["ignore", "ignore", "pipe"],
});
let cookie = "";
const request = (route, body, source = origin) =>
  fetch("http://127.0.0.1:4196" + route, {
    redirect: "manual",
    headers: { origin: source, cookie, "content-type": "application/json" },
    ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
  });
try {
  const [log] = await once(server.stderr, "data");
  assert.match(String(log), /listening/);
  const health = await request("/api/health");
  assert.equal(health.status, 200);
  const denied = await request("/api");
  for (const response of [health, denied, await request("/about")]) {
    const h = response.headers;
    assert.equal(h.get("cache-control"), "no-store");
    assert.equal(h.get("x-frame-options"), "DENY");
    assert.equal(h.get("referrer-policy"), "no-referrer");
    assert.equal(h.get("x-content-type-options"), "nosniff");
    assert.equal(h.get("cross-origin-resource-policy"), "same-origin");
    assert.equal(h.get("cross-origin-opener-policy"), "same-origin");
    assert.equal(h.get("access-control-allow-origin"), null);
    assert.match(h.get("strict-transport-security"), /max-age=31536000/);
    const csp = h.get("content-security-policy");
    for (const rule of [
      "default-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'none'",
      "form-action 'self'",
    ])
      assert.ok(csp.split("; ").includes(rule));
    assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
  }
  const rejected = await denied.json();
  assert.deepEqual(Object.keys(rejected).sort(), ["error", "requestId"]);
  assert.equal(rejected.requestId, denied.headers.get("x-request-id"));
  const noOrigin = await fetch("http://127.0.0.1:4196/api/errors", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify("ui_failure"),
  });
  assert.equal(noOrigin.status, 403);
  for (const [type, body, status] of [
    ["text/plain", "sample", 415],
    ["application/json", "{", 400],
    ["application/json", JSON.stringify("a".repeat(65)), 413],
  ]) {
    const response = await fetch("http://127.0.0.1:4196/api/errors", {
      method: "POST",
      headers: { origin, "content-type": type },
      body,
    });
    assert.equal(response.status, status);
  }
  process.stdout.write(
    "PASS headers, origin policy, request limits and safe errors\n",
  );
  assert.equal((await request("/api")).status, 401);
  assert.equal((await request("/")).status, 303);
  assert.equal((await request("/privacy")).status, 200);
  assert.equal((await request("/no-page")).status, 404);
  assert.equal(
    (await request("/api/login", { password }, "https://other.example")).status,
    403,
  );
  const r = await request("/api/login", { password });
  assert.equal(r.status, 200);
  const sessionCookie = r.headers
    .getSetCookie()
    .find((value) => value.startsWith("__Host-eventsync="));
  for (const flag of ["Secure", "HttpOnly", "SameSite=Strict", "Path=/"])
    assert.ok(sessionCookie.split("; ").includes(flag));
  assert.ok(r.headers.has("strict-transport-security"));
  assert.ok(r.headers.has("content-security-policy"));
  cookie = r.headers.get("set-cookie").split(";")[0];
  const { id, revision } = await (await request("/api")).json();
  assert.ok(id);
  assert.equal(
    (
      await request("/api", {
        action: "approve",
        id,
        revision,
        details: { venue: "", time: "33:99" },
      })
    ).status,
    400,
  );
  assert.ok(
    (await (await request("/api", { action: "proof", id, revision })).json())
      .match,
  );
  await request("/api/logout", {});
  assert.equal((await request("/api")).status, 401);
  for (let i = 0; i < 4; i++)
    assert.equal(
      (await request("/api/login", { password: "invalid" })).status,
      401,
    );
  assert.equal(
    (await request("/api/login", { password: "invalid" })).status,
    429,
  );
  process.stdout.write("PASS organizer gate, logout and rate limit\n");
} finally {
  if (server.exitCode === null) {
    const done = once(server, "exit");
    server.kill();
    await done;
  }
}
