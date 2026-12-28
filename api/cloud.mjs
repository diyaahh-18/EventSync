import { hostedConfig, serviceHeaders } from "../hosted/config.mjs";
import { z } from "zod";
import { randomUUID, createHash } from "node:crypto";
import { command, boardId, Failure } from "../schemas.mjs";
import { decodePoster } from "../poster-data.mjs";
import { demo, attendee, projection, view } from "../hosted/features.mjs";
import { openBoard, prove } from "../hosted/ledger.mjs";

const credentials = z
  .object({
    username: z.string().trim().email().max(254),
    password: z.string().min(12).max(128),
  })
  .strict();
const cookie = "__Host-es-account";
const table = "/rest/v1/eventsync_boards";
const bucket = "/storage/v1/object/eventsync-posters/";
const fail = (status, message) => {
  throw new Failure(status, message);
};
const windows = new Map();
function throttle(key, max) {
  const now = Date.now();
  if (windows.size >= 4096)
    for (const [k, v] of windows) if (v.until <= now) windows.delete(k);
  let slot = windows.get(key);
  if (!slot || slot.until <= now) {
    if (windows.size >= 4096) fail(429, "Try again shortly.");
    windows.set(key, (slot = { until: now + 60000, count: 0 }));
  }
  if (++slot.count > max)
    fail(429, "Too many requests. Try again in a minute.");
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const send = (value, status = 200) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(value));
  };
  const setSession = (value, age) =>
    res.setHeader(
      "Set-Cookie",
      cookie +
        "=" +
        value +
        "; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
        age,
    );
  try {
    const { url, key, secret, enabled } = hostedConfig();
    const SITE_ORIGIN = (
      process.env.SITE_ORIGIN || "https://eventsync-snowy.vercel.app"
    ).replace(/\/$/, "");
    const op = req.query.op;
    if (!enabled) fail(503, "Organizer accounts are not configured yet.");
    const post = req.method === "POST";
    if (!post && req.method !== "GET") fail(405, "Unsupported method.");
    if (
      post &&
      (req.headers.origin !== SITE_ORIGIN ||
        req.headers["content-type"]?.split(";")[0] !== "application/json")
    )
      fail(403, "Open EventSync directly and try again.");
    if (post) {
      const limit = ["events", "board"].includes(op) ? 4 * 1024 * 1024 : 4096;
      if (
        Number(req.headers["content-length"]) > limit ||
        Buffer.byteLength(JSON.stringify(req.body ?? null)) > limit
      )
        fail(413, "Request too large.");
    }
    const ip =
      (process.env.VERCEL === "1" &&
        req.headers["x-vercel-forwarded-for"]?.split(",")[0].trim()) ||
      req.socket?.remoteAddress ||
      "unknown";
    throttle(ip, op === "live" ? 1500 : 120);
    const call = (path, options = {}, token = null) =>
      fetch(url + path, {
        ...options,
        redirect: "error",
        signal: AbortSignal.timeout(10000),
        headers: {
          ...(token !== null ? { apikey: key } : serviceHeaders(secret)),
          ...(token ? { Authorization: "Bearer " + token } : {}),
          ...options.headers,
        },
      });
    const json = (method, obj) => ({
      method,
      headers: {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      },
      body: JSON.stringify(obj),
    });
    const checked = async (path, options) => {
      const r = await call(path, options);
      if (r.status === 409) fail(409, "Event changed. Reload and retry.");
      if (!r.ok) throw Error("storage");
      return r;
    };
    const startSession = (result) => {
      if (
        !result.user?.email_confirmed_at ||
        !result.access_token ||
        !Number.isSafeInteger(result.expires_in) ||
        result.expires_in <= 0
      )
        fail(401, "Confirm your email and sign in again.");
      setSession(result.access_token, Math.min(3600, result.expires_in));
      return send({ ok: true });
    };
    const token = req.headers.cookie?.match(
      /(?:^|; *)__Host-es-account=([A-Za-z0-9._-]+)/,
    )?.[1];
    if (post && op === "account/logout") {
      setSession("", 0);
      if (token)
        await call(
          "/auth/v1/logout?scope=local",
          { method: "POST" },
          token,
        ).catch(() => {});
      return send({ ok: true });
    }
    if (post && ["account/verify", "account/resend"].includes(op)) {
      const resend = op === "account/resend";
      throttle(op + ":" + ip, resend ? 2 : 6);
      const fields = { username: credentials.shape.username };
      const schema = resend
        ? z.object(fields)
        : z.object({ ...fields, code: z.string().regex(/^[0-9]{6,10}$/) });
      const input = schema.strict().parse(req.body);
      const email = input.username.toLowerCase();
      throttle(
        op + ":email:" + createHash("sha256").update(email).digest("hex"),
        resend ? 1 : 6,
      );
      const path = resend
        ? "/auth/v1/resend?redirect_to=" +
          encodeURIComponent(SITE_ORIGIN + "/workspace")
        : "/auth/v1/verify";
      const auth = await call(
        path,
        json("POST", {
          type: "signup",
          email,
          ...(!resend && { token: input.code }),
        }),
        "",
      );
      if (auth.status === 429) fail(429, "Please wait before trying again.");
      if (!auth.ok)
        fail(
          400,
          resend
            ? "Could not resend. Try again later."
            : "That code is invalid or expired. Enter the latest code or request a new one.",
        );
      if (resend) return send({ confirmation: true });
      const result = await auth.json();
      if (!result.access_token) fail(401, "Sign in again to continue.");
      return startSession(result);
    }
    if (post && ["account/register", "account/login"].includes(op)) {
      throttle("auth:" + ip, 10);
      const { username: email, password } = credentials.parse(req.body);
      const signup = op === "account/register";
      const path = signup
        ? "/auth/v1/signup?redirect_to=" +
          encodeURIComponent(SITE_ORIGIN + "/workspace")
        : "/auth/v1/token?grant_type=password";
      const auth = await call(path, json("POST", { email, password }), "");
      if (auth.status === 429) fail(429, "Please wait before trying again.");
      if (!auth.ok)
        fail(
          400,
          signup
            ? "Could not register. Check your email and password."
            : "Check your email, password and email confirmation.",
        );
      const result = await auth.json();
      if (!result.access_token) {
        if (!signup) fail(401, "Please sign in again.");
        return send({ confirmation: true });
      }
      return startSession(result);
    }
    if (op === "live")
      return await attendee({ req, res, checked, send, origin: SITE_ORIGIN });
    const cmd = post ? command.parse(req.body) : null;
    if (
      cmd?.action === "judge" ||
      (cmd?.action !== "create" &&
        ["board", "history", "current", "workspace"].includes(op) &&
        (req.query.judge !== undefined ||
          req.query.event === undefined ||
          req.query.event === "tech"))
    ) {
      return await demo({
        req,
        res,
        op,
        cmd,
        checked,
        json,
        send,
        limit: (key, max) => throttle(key + ":" + ip, max),
      });
    }
    const session = token ? await call("/auth/v1/user", {}, token) : null;
    if (session && !session.ok && ![401, 403].includes(session.status))
      throw Error("auth");
    const identity = session?.ok ? await session.json() : null;
    const user = identity?.email_confirmed_at ? identity : null;
    if (token && !user) setSession("", 0);
    if (!post && op === "account") {
      if (!user) return send({ username: null, expires: null });
      const { exp } = JSON.parse(Buffer.from(token.split(".")[1], "base64url"));
      return send({ username: user.email, expires: exp * 1000 });
    }
    if (!user) fail(401, "Please sign in.");
    const owner = z.string().uuid().parse(user.id);
    const isOwnPoster = (path) =>
      typeof path === "string" &&
      path.startsWith(owner + "/") &&
      /^[0-9a-f-]{36}\.webp$/.test(path.slice(owner.length + 1));
    const mine = table + "?owner=eq." + owner;
    if (!post && op === "events")
      return send(
        await (
          await checked(mine + "&select=id,name,archived&order=updated_at.desc")
        ).json(),
      );
    if (
      ![
        "board",
        "current",
        "history",
        "poster",
        "events",
        "workspace",
      ].includes(op)
    )
      fail(404, "Unknown route.");
    if (post && !["events", "board"].includes(op))
      fail(405, "Unsupported method.");
    if (
      cmd &&
      ![
        "create",
        "manage",
        "check",
        "share",
        "unshare",
        "archive",
        "restore",
        "proof",
      ].includes(cmd.action)
    )
      fail(400, "Invalid operation.");
    const creating = cmd?.action === "create";
    if (post) throttle("write:" + owner, 30);
    const id = creating ? null : boardId.parse(req.query.event);
    const target = mine + "&id=eq." + id;
    const row = creating
      ? null
      : (
          await (
            await checked(
              target +
                "&select=" +
                (op === "poster"
                  ? "poster"
                  : "snapshot,revision,poster,archived"),
            )
          ).json()
        )[0];
    if (!creating && !row) fail(404, "Event not found.");
    if (!post && op === "poster") {
      if (!isOwnPoster(row.poster)) fail(404, "Poster unavailable.");
      const file = await checked(bucket + row.poster);
      res.setHeader("Content-Type", "image/webp");
      res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      return res.end(Buffer.from(await file.arrayBuffer()));
    }
    if (cmd && !creating && (cmd.id !== id || cmd.revision !== row.revision))
      fail(409, "Reload the latest decision.");
    if (cmd?.action === "proof") return send(await prove(row.snapshot));
    if (row?.archived && cmd && !["restore", "unshare"].includes(cmd.action))
      fail(400, "Restore this event before editing.");
    if (cmd?.action === "check" && (cmd.index === 0) !== Boolean(cmd.poster))
      fail(400, "Check the poster upload.");
    if (creating && cmd.samples && !cmd.poster) fail(400, "Attach the poster.");
    const image = cmd?.poster ? decodePoster(cmd.poster) : null;
    if (image && cmd.action === "check")
      cmd.asset = createHash("sha256").update(image).digest("hex");
    if (row && row.snapshot?.id !== id) throw Error("state");
    const { board, snapshot } = await openBoard(row?.snapshot, cmd);
    if (!cmd) return send(view(board, op, req.query.before));
    if (JSON.stringify(snapshot).length > 900000)
      fail(413, "Board history is full. Create a new event.");
    let poster = row?.poster || null;
    if (image) {
      poster = owner + "/" + randomUUID() + ".webp";
      await checked(bucket + poster, {
        method: "POST",
        headers: { "Content-Type": "image/webp" },
        body: image,
      });
    }
    const record = {
      ...projection(board),
      archived: board.archived,
      name: board.profile.name,
      revision: board.revision,
      snapshot,
      poster,
      updated_at: new Date().toISOString(),
    };
    const saved = creating
      ? await checked(table, json("POST", { ...record, owner, id: board.id }))
      : await checked(
          target + "&revision=eq." + row.revision,
          json("PATCH", record),
        );
    if (!(await saved.json()).length) {
      if (image)
        await call(bucket + poster, { method: "DELETE" }).catch(() => {});
      fail(409, "Another edit was saved. Reload.");
    }
    if (image && isOwnPoster(row?.poster))
      await call(bucket + row.poster, { method: "DELETE" }).catch(() => {});
    return send(board);
  } catch (e) {
    if (e instanceof Failure) return send({ error: e.message }, e.status);
    if (e instanceof z.ZodError)
      return send({ error: "Check your email and the required fields." }, 400);
    process.stderr.write('{"event":"hosted_request_failed"}\n');
    return send(
      { error: "Could not reach your workspace. Try again shortly." },
      503,
    );
  }
}
