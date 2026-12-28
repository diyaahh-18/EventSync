import { createHash, randomBytes } from "node:crypto";
import QRCode from "qrcode";
import { boardId, Failure } from "../schemas.mjs";
import { openBoard, prove } from "./ledger.mjs";

const demos = "/rest/v1/eventsync_demos";
const hash = (value) => createHash("sha256").update(value).digest("hex");
const fail = (status, message) => {
  throw new Failure(status, message);
};
const approval = (b) =>
  b.events.findLast((e) => ["original", "approval"].includes(e.kind));
const liveLink = (b) =>
  b.archived
    ? null
    : b.events.findLast((e) => ["sharing", "archive"].includes(e.kind))?.link ||
      null;
export function projection(b) {
  const token = liveLink(b);
  return {
    live_hash: token ? hash(token) : null,
    live_details: token
      ? {
          name: b.profile.name,
          approved: b.approved,
          approvedAt: approval(b).at,
        }
      : null,
  };
}
export function view(board, op, before) {
  const { id, revision, events, approved } = board;
  if (op === "current") return { id, revision, approved };
  if (op === "history") {
    const list = events.filter((e) =>
      ["original", "approval"].includes(e.kind),
    );
    const end = before === undefined ? list.length : Number(before);
    if (!Number.isSafeInteger(end) || end < 1 || end > list.length)
      fail(400, "Invalid history page.");
    const start = Math.max(0, end - 20);
    return {
      id,
      revision,
      items: list.slice(start, end).reverse(),
      before: start || null,
      previous: list[start - 1]?.details ?? null,
    };
  }
  if (op === "workspace") {
    const digest = (record) => hash(JSON.stringify({ board: id, record }));
    return {
      ...board,
      link: liveLink(board),
      checked: Date.now(),
      fingerprint: digest(approval(board)),
      events: events.map((e, i) => ({
        ...e,
        entryId: board.entries[i].id,
        ...(["original", "approval"].includes(e.kind)
          ? { hash: digest(e) }
          : {}),
      })),
    };
  }
  return board;
}
export async function attendee({ req, res, checked, send, origin }) {
  const { link, format } = req.query;
  if (
    req.method !== "GET" ||
    typeof link !== "string" ||
    !/^[0-9a-f]{48}$/.test(link)
  )
    fail(404, "Link unavailable.");
  const query = "?select=live_details&live_hash=eq." + hash(link);
  const lookup = async (path) =>
    (await (await checked(path)).json())[0]?.live_details;
  const decision =
    (await lookup("/rest/v1/eventsync_boards" + query)) ||
    (await lookup(demos + query + "&expires_at=gt.now"));
  if (!decision) fail(404, "Link unavailable.");
  if (!format) {
    const { name, approved, approvedAt } = decision;
    const { venue, date, time } = approved;
    return send({
      name,
      approved: { venue, date, time },
      approvedAt,
      verifiedAt: Date.now(),
    });
  }
  const url = origin + "/live/" + link;
  const svg = format === "svg";
  const image = svg
    ? await QRCode.toString(url, { type: "svg", margin: 4 })
    : await QRCode.toBuffer(url, { width: 640, margin: 4 });
  res.setHeader("Content-Type", svg ? "image/svg+xml" : "image/png");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  if (svg)
    res.setHeader("Content-Disposition", "attachment; filename=EventSync.svg");
  res.end(image);
}

export async function demo({ req, res, op, cmd, checked, json, send, limit }) {
  const starting = cmd?.action === "judge";
  const judge = starting || req.query.judge !== undefined;
  const slot = starting
    ? null
    : judge
      ? boardId.parse(req.query.judge)
      : req.query.event === "tech"
        ? "tech"
        : "pulse";
  if (!["board", "history", "current", "workspace"].includes(op))
    fail(404, "Unknown demo.");
  if (
    cmd &&
    (op !== "board" ||
      ![
        "judge",
        "proof",
        "approve",
        "fix",
        "all",
        "late",
        ...(!judge ? ["manage", "copy", "reset", "share", "unshare"] : []),
      ].includes(cmd.action))
  )
    fail(403, "Unavailable in this demo.");
  let session = req.headers.cookie?.match(
    /(?:^|; *)__Host-es-demo=([0-9a-f]{48})(?:;|$)/,
  )?.[1];
  if (!session) {
    if (judge && !starting) fail(410, "Demo expired.");
    session = randomBytes(24).toString("hex");
    res.setHeader(
      "Set-Cookie",
      "__Host-es-demo=" +
        session +
        "; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400",
    );
  }
  const owner = hash(session);
  const target = demos + "?owner=eq." + owner + "&slot=eq." + slot;
  const row = starting
    ? null
    : (
        await (
          await checked(target + "&select=id,snapshot,revision,expires_at")
        ).json()
      )[0];
  const expired = !row || Date.parse(row.expires_at) <= Date.now();
  if (expired && !starting && (judge || cmd))
    fail(judge ? 410 : 409, "Demo expired. Reload the page.");
  if (row && row.snapshot.id !== row.id) throw Error("Demo mismatch");
  if (cmd && !starting && (cmd.id !== row.id || cmd.revision !== row.revision))
    fail(409, "Reload the latest decision.");
  if (cmd?.action === "proof") {
    await limit("proof", 8);
    return send(await prove(row.snapshot));
  }
  const seed = expired || cmd?.action === "reset";
  if (seed) await limit("seed", 12);
  if (cmd) await limit("demo-write", 45);
  if (!seed && cmd && row.revision >= 256)
    fail(400, "Reset the demo to continue.");
  const { board, snapshot } = seed
    ? await openBoard(null, { action: "seed", mode: judge ? "judge" : slot })
    : await openBoard(row.snapshot, cmd);
  if (seed || cmd) {
    const record = {
      snapshot,
      id: board.id,
      revision: board.revision,
      expires_at: new Date(
        Date.now() + (judge ? 3600000 : 86400000),
      ).toISOString(),
      ...projection(board),
    };
    const saved = row
      ? await checked(
          target + "&id=eq." + row.id + "&revision=eq." + row.revision,
          json("PATCH", record),
        )
      : await checked(
          demos,
          json("POST", { owner, slot: slot || board.id, ...record }),
        );
    if (!(await saved.json()).length) fail(409, "Demo changed. Please reload.");
    if (!row)
      await checked(demos + "?expires_at=lt.now", { method: "DELETE" }).catch(
        () => {},
      );
  }
  return send(view(board, op, req.query.before));
}
