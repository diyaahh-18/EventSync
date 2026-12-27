import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
const root = await mkdtemp(join(tmpdir(), "es-launch-"));
const data = join(root, "data");
const restored = join(root, "restored");
const random = () => randomBytes(32).toString("hex");
const origin = "https://eventsync.example";
Object.assign(process.env, {
  DATA_DIR: data,
  BACKUP_DIR: join(root, "snapshots"),
  BACKUP_KEEP: "2",
  BACKUP_KEY: random(),
  METRICS_TOKEN: random(),
  ACCESS_MODE: "personal",
  NODE_ENV: "production",
  HOST: "127.0.0.1",
  PORT: "4198",
  PUBLIC_ORIGIN: origin,
  ORGANIZER_PASSWORD: "",
  CONTACT_EMAIL: "test@example.org",
});
const { backup, restore } = await import("./backups.mjs");
let server;
async function start(dir) {
  server = spawn(process.execPath, ["server.mjs"], {
    env: { ...process.env, DATA_DIR: dir },
    stdio: ["ignore", "ignore", "pipe"],
  });
  const [msg] = await once(server.stderr, "data");
  assert.match(String(msg), /listening/);
}
async function stop() {
  if (server?.exitCode === null) {
    server.kill();
    await once(server, "exit");
  }
  server = null;
}
const request = (route, body, cookie = "", authorization = "") =>
  fetch("http://127.0.0.1:4198" + route, {
    redirect: "manual",
    headers: {
      "content-type": "application/json",
      origin,
      cookie,
      authorization,
    },
    ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
  });
const register = async (username, password, method = "register") => {
  const r = await request("/api/account/" + method, { username, password });
  assert.equal(r.status, 200);
  const flags = r.headers.get("set-cookie").split("; ");
  for (const flag of ["Secure", "HttpOnly", "SameSite=Strict", "Path=/"])
    assert.ok(flags.includes(flag));
  return r.headers.get("set-cookie").split(";")[0];
};
const valid = async (...args) => {
  const r = await request(...args);
  assert.equal(r.status, 200);
  return r.json();
};
try {
  await start(data);
  assert.equal((await request("/")).status, 200);
  assert.equal((await request("/api/login", {})).status, 404);
  assert.deepEqual(await valid("/api/account"), {
    username: null,
    expires: null,
  });
  for (const path of ["/api/account/google/start", "/api/account/google"]) {
    assert.equal((await request(path, {})).status, 404);
  }
  const checker = await request("/checker");
  assert.doesNotMatch(
    checker.headers.get("content-security-policy"),
    /accounts\.google\.com/,
  );
  assert.equal((await request("/api/metrics")).status, 404);
  assert.equal((await request("/api/errors", { url: "secret" })).status, 400);
  assert.equal((await request("/api/errors", "ui_failure")).status, 202);
  const metrics = await valid(
    "/api/metrics",
    null,
    "",
    "Bearer " + process.env.METRICS_TOKEN,
  );
  assert.equal(metrics.ui_failure, 1);
  assert.ok(metrics.backupsEnabled);
  const { id, revision, approved } = await valid("/api");
  assert.equal(
    (await request("/api", { action: "reset", id, revision })).status,
    403,
  );
  const create = {
    action: "create",
    id,
    revision,
    profile: {
      name: "Summer",
      organizer: "Club",
      description: "",
      contact: "",
    },
    details: approved,
  };
  assert.equal((await request("/api", create)).status, 401);
  const password = random(),
    owner = await register("synthetic", password),
    other = await register("visitor", random());
  let event = await valid("/api", create, owner);
  const route = "/api?event=" + event.id;
  assert.equal((await request(route, null, other)).status, 404);
  const act = async (action, extra = {}) => {
    event = await valid(
      route,
      { action, id: event.id, revision: event.revision, ...extra },
      owner,
    );
  };
  const command = {
    id: event.id,
    revision: event.revision,
    action: "check",
    index: 3,
    samples: approved,
  };
  assert.equal((await request(route, command, other)).status, 404);
  for (const change of [
    { index: 4 },
    { unknown: true },
    { samples: { venue: "<Hall>" } },
    { samples: { venue: "x".repeat(61) } },
  ]) {
    assert.equal(
      (await request(route, { ...command, ...change }, owner)).status,
      400,
    );
  }
  const upload = "/api/events?event=" + event.id;
  const invalidImage = Buffer.from(
    "This is a plain text fixture, not a poster.",
  ).toString("base64");
  assert.equal(
    (
      await request(
        upload,
        { ...command, index: 0, poster: invalidImage },
        owner,
      )
    ).status,
    400,
  );
  assert.equal(
    (await request("/api/poster?event=" + event.id, null, owner)).status,
    404,
  );
  assert.deepEqual(await valid(route, null, owner), event);
  await act("check", { index: 3, samples: approved });
  assert.equal((await request(route, command, owner)).status, 409);
  assert.deepEqual(await valid(route, null, owner), event);
  process.stdout.write(
    "PASS input, upload, private writes and stale revision guards\n",
  );
  await act("share");
  const live = "/api/live/" + event.events.at(-1).link;
  const guest = await valid(live);
  assert.deepEqual(guest.approved, approved);
  assert.deepEqual(Object.keys(guest).sort(), [
    "approved",
    "approvedAt",
    "name",
    "verifiedAt",
  ]);
  assert.equal((await request(live)).headers.get("cache-control"), "no-store");
  await act("unshare");
  for (const suffix of ["", "/qr", "/qr.svg"])
    assert.equal((await request(live + suffix)).status, 404);
  await act("share");
  const renewed = "/api/live/" + event.events.at(-1).link;
  assert.notEqual(renewed, live);
  await act("archive");
  await act("restore");
  assert.equal((await request(renewed)).status, 404);
  assert.equal((await request(live)).status, 404);
  await act("share");
  assert.notEqual(live, "/api/live/" + event.events.at(-1).link);
  await stop();
  await mkdir(join(data, ".board.posters"), { recursive: true });
  await writeFile(join(data, ".board.posters", "sample.webp"), "test image");
  const oldest = await backup();
  await backup();
  const file = await backup();
  await assert.rejects(readFile(oldest), { code: "ENOENT" });
  const key = process.env.BACKUP_KEY;
  process.env.BACKUP_KEY = random();
  await assert.rejects(restore(file, restored));
  process.env.BACKUP_KEY = key;
  await restore(file, restored);
  await assert.rejects(restore(file, restored));
  assert.equal(
    await readFile(join(restored, ".board.posters", "sample.webp"), "utf8"),
    "test image",
  );
  await start(restored);
  assert.equal((await request(route, null, owner)).status, 404);
  const session = await register("synthetic", password, "login");
  assert.deepEqual(await valid(route, null, session), event);
  assert.equal((await request("/api/account/logout", {}, session)).status, 200);
  assert.equal((await request(route, null, session)).status, 404);
  process.stdout.write(
    "PASS production personal access, monitoring, QR revocation, encrypted restore and re-login\n",
  );
} finally {
  await stop();
  await rm(root, { recursive: true, force: true });
}
