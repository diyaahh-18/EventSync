import fs from "node:fs/promises";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify, isDeepStrictEqual } from "node:util";
import lock from "proper-lockfile";
import { data, ttl } from "./config.mjs";
import { Failure } from "./security.mjs";
import { createHash } from "node:crypto";
import { techSpark, read, create, newEvent, change, close } from "./board.mjs";
const run = promisify(execFile);
await fs.mkdir(data, { recursive: true, mode: 0o700 });
const file = path.join(data, ".board");
const release = await lock.lock(data, {
  lockfilePath: file + ".lock",
  stale: 30000,
});
async function reset() {
  const next = await create();
  await fs.writeFile(file + ".tmp", next.id, { mode: 0o600 });
  await fs.rename(file + ".tmp", file);
  return next;
}
let state;
try {
  state = await read(await fs.readFile(file, "utf8"));
} catch (err) {
  if (err.code !== "ENOENT") throw err;
  state = await reset();
}
// Only board IDs and private owner IDs are indexed locally. Profiles, decisions and channel state come from MCP.
let tech;
try {
  tech = await read(await fs.readFile(file + ".tech", "utf8"));
} catch (e) {
  if (e.code !== "ENOENT") throw e;
  tech = await techSpark();
  await fs.writeFile(file + ".tech", tech.id, { flag: "wx", mode: 0o600 });
}
const catalog = file + ".events";
const registry = new Map(),
  owners = new Map();
let ids = [];
try {
  ids = JSON.parse(await fs.readFile(catalog, "utf8"));
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}
for (const record of ids) {
  // Legacy boards without ownership stay inaccessible until assigned offline.
  const { id, owner } =
    typeof record === "string" ? { id: record, owner: null } : record;
  owners.set(id, owner);
  registry.set(id, await read(id));
}
function owns(id, user) {
  return Boolean(user?.id) && owners.get(id) === user.id;
}
export function listEvents(user) {
  return [state, ...[...registry.values()].filter((b) => owns(b.id, user))].map(
    ({ id, profile, archived }) => ({
      id,
      name: profile.name,
      archived,
      demo: id === state.id,
    }),
  );
}
const posterDir = file + ".posters";
function decodePoster(encoded) {
  let bytes = Buffer.from(encoded, "base64");
  const invalid = () => {
    throw new Failure(400, "Invalid poster image");
  };
  if (
    bytes.length < 30 ||
    bytes.length > 2097152 ||
    bytes.toString("base64") !== encoded
  )
    invalid();
  // Chromium wraps the opaque frame with an sRGB profile. Discard that profile.
  if (bytes.length >= 68 && bytes.toString("latin1", 12, 16) === "VP8X") {
    if (
      bytes.readUInt32LE(4) !== bytes.length - 8 ||
      bytes.readUInt32LE(16) !== 10 ||
      bytes[20] !== 32 ||
      bytes.toString("latin1", 30, 34) !== "ICCP"
    )
      invalid();
    const size = bytes.readUInt32LE(34);
    const start = 38 + size + (size % 2);
    if (start + 18 > bytes.length) invalid();
    bytes = Buffer.concat([bytes.subarray(0, 12), bytes.subarray(start)]);
    bytes.writeUInt32LE(bytes.length - 8, 4);
  }
  // Accept only the single, opaque VP8 frame emitted by the creation canvas.
  if (
    bytes.toString("latin1", 0, 4) !== "RIFF" ||
    bytes.readUInt32LE(4) !== bytes.length - 8 ||
    bytes.toString("latin1", 8, 16) !== "WEBPVP8 " ||
    bytes.readUInt32LE(16) + (bytes.readUInt32LE(16) % 2) !==
      bytes.length - 20 ||
    bytes.readUIntLE(23, 3) !== 0x2a019d
  )
    invalid();
  for (const offset of [26, 28]) {
    const n = bytes.readUInt16LE(offset);
    if (!n || n > 2048) invalid();
  }
  return bytes;
}
export async function posterFor(id, user) {
  const file = registry.get(id)?.posterFile;
  if (!owns(id, user) || !file) throw new Failure(404, "Poster unavailable");
  return fs.readFile(
    path.join(
      posterDir,
      file === "original" ? id + ".webp" : id + "-" + file + ".webp",
    ),
  );
}
let adding = false;
async function register(cmd, user) {
  if (!user?.id) throw new Failure(401, "Sign in to create private events.");
  if (adding) throw new Failure(409, "Creating another event");
  if (registry.size >= 100) throw new Failure(400, "Event limit reached");
  adding = true;
  try {
    const image = cmd.poster ? decodePoster(cmd.poster) : null;
    const board = await newEvent(cmd, user.username);
    if (image) {
      await fs.mkdir(posterDir, { recursive: true, mode: 0o700 });
      await fs.writeFile(path.join(posterDir, board.id + ".webp"), image, {
        mode: 0o600,
        flag: "wx",
      });
    }
    await fs.writeFile(
      catalog + ".tmp",
      JSON.stringify(
        [...owners, [board.id, user.id]].map(([id, owner]) => ({ id, owner })),
      ),
      { mode: 0o600 },
    );
    await fs.rename(catalog + ".tmp", catalog);
    owners.set(board.id, user.id);
    registry.set(board.id, board);
    return board;
  } finally {
    adding = false;
  }
}
const judges = new Map(),
  busy = new Set();
setInterval(() => {
  for (const [id, s] of judges)
    if (s.until < Date.now() && !busy.has(id)) judges.delete(id);
}, 60000).unref();
export function current(id, custom = false, user) {
  if (custom && id === "tech") return tech;
  if (custom) {
    if (!owns(id, user) || !registry.has(id))
      throw new Failure(404, "Event unavailable");
    return registry.get(id);
  }
  if (id === null) return state;
  const session = judges.get(id);
  if (
    !session ||
    !user?.scope ||
    session.scope !== user.scope ||
    session.until < Date.now()
  )
    throw new Failure(410, "Walkthrough expired");
  return session.board;
}
export async function execute(id, cmd, custom = false, user) {
  const active = current(id, custom, user);
  if (
    cmd.id !== active.id ||
    cmd.revision !== active.revision ||
    busy.has(active.id)
  )
    throw new Failure(409, "Refresh and try again");
  if (busy.size >= 6) throw new Failure(503, "Server busy");
  busy.add(active.id);
  try {
    if (cmd.action === "proof") {
      const start = Date.now();
      const child = run(process.execPath, ["board.mjs", active.id], {
        timeout: 15000,
        maxBuffer: 16 * 1024 * 1024,
        env: {
          PATH: process.env.PATH,
          DATA_DIR: data,
          NODE_ENV: "development",
        },
      });
      const recovered = JSON.parse((await child).stdout);
      return {
        match: isDeepStrictEqual(active, recovered),
        pid: child.child.pid,
        elapsed: Date.now() - start,
        id: recovered.id,
        approved: recovered.approved,
        count: recovered.entries.length,
        approvalEntry:
          recovered.entries[
            recovered.events.findLastIndex(
              (e) => e.kind === "original" || e.kind === "approval",
            )
          ].id,
        latestEvidence:
          recovered.entries[
            recovered.events.findLastIndex(
              (e) => e.kind === "evidence" || e.kind === "arrival",
            )
          ]?.id ?? null,
      };
    }
    if (
      id &&
      !custom &&
      ["manage", "create", "copy", "archive", "restore"].includes(cmd.action)
    )
      throw new Failure(403, "Exit judge mode first");
    if (cmd.action === "create") {
      if (cmd.samples && !cmd.poster)
        throw new Failure(400, "Attach a poster before checking it.");
      return register(cmd, user);
    }
    if (active.checks && ["fix", "all", "late", "copy"].includes(cmd.action))
      throw new Failure(
        400,
        "Check the actual announcement to update this channel.",
      );
    if (
      cmd.action === "check" &&
      (!active.checks ||
        !owns(id, user) ||
        Boolean(cmd.poster) !== (cmd.index === 0))
    )
      throw new Failure(
        400,
        "Check a personal announcement with the matching source.",
      );
    if (
      (!custom || id === "tech") &&
      ["share", "unshare", "archive", "restore"].includes(cmd.action)
    )
      throw new Failure(400, "Demo cannot be archived");
    if (
      active.archived &&
      !["restore", "judge", "unshare"].includes(cmd.action)
    )
      throw new Failure(409, "Restore this event before editing");
    if (cmd.action === "judge") {
      if (judges.size >= 128) throw new Failure(429, "Demo capacity reached");
      const board = await create(true);
      judges.set(board.id, {
        board,
        scope: user.scope,
        until: Date.now() + ttl * 60000,
      });
      return board;
    }
    if (id && cmd.action === "reset")
      throw new Failure(400, "Exit the walkthrough first");
    if (active.revision >= 2000 && !["reset", "unshare"].includes(cmd.action))
      throw new Failure(409, "Archive this board before continuing");
    if (cmd.action === "check" && cmd.poster) {
      const image = decodePoster(cmd.poster);
      cmd.asset = createHash("sha256").update(image).digest("hex");
      await fs.mkdir(posterDir, { recursive: true, mode: 0o700 });
      const file = path.join(posterDir, id + "-" + cmd.asset + ".webp");
      await fs.writeFile(file + ".tmp", image, { mode: 0o600 });
      await fs.rename(file + ".tmp", file);
    }
    const next =
      cmd.action === "reset"
        ? await reset()
        : await change(
            active,
            cmd,
            custom && id !== "tech" ? user.username : "Demo organizer",
          );
    if (custom && id === "tech") tech = next;
    else if (custom) registry.set(id, next);
    else if (id) judges.get(id).board = next;
    else state = next;
    return next;
  } finally {
    busy.delete(active.id);
  }
}
export async function workspace(id, user) {
  const b = await read(current(id, id !== null, user).id);
  const record = b.events.findLast((e) =>
    ["approval", "original"].includes(e.kind),
  );
  const digest = (record) =>
    createHash("sha256")
      .update(JSON.stringify({ board: b.id, record }))
      .digest("hex");
  const fingerprint = digest(record);
  const link = b.archived
    ? null
    : id === null
      ? "pulse"
      : id === "tech"
        ? "tech"
        : b.events.findLast((e) => e.kind === "sharing" || e.kind === "archive")
            ?.link;
  return {
    id: b.id,
    profile: b.profile,
    approved: b.approved,
    archived: b.archived,
    cards: b.cards,
    checks: b.checks,
    events: b.events.map((e, i) => ({
      ...e,
      entryId: b.entries[i].id,
      ...(["original", "approval"].includes(e.kind) ? { hash: digest(e) } : {}),
    })),
    revision: b.revision,
    link,
    fingerprint,
    checked: Date.now(),
  };
}
const liveSnapshots = new WeakMap();
export async function liveDecision(token) {
  const active =
    token === "tech"
      ? tech
      : token === "pulse"
        ? state
        : [...registry.values()].find(
            (board) =>
              !board.archived &&
              board.events.findLast(
                (e) => e.kind === "sharing" || e.kind === "archive",
              )?.link === token,
          );
  if (!active) throw new Failure(404, "Live link unavailable");
  // One writer holds the data lock. A successful MCP commit replaces the board
  // object, so the prior projection cannot survive a change or revocation.
  let decision = liveSnapshots.get(active);
  if (!decision) {
    decision = {
      name: active.profile.name,
      approved: active.approved,
      approvedAt: active.events.findLast((e) =>
        ["original", "approval"].includes(e.kind),
      ).at,
    };
    liveSnapshots.set(active, decision);
  }
  return { ...decision, verifiedAt: Date.now() };
}
export async function ready() {
  const recovered = await read(state.id);
  return recovered.revision === state.revision;
}
export async function shutdown() {
  await close();
  await release();
}
