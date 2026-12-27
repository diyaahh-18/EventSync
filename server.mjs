import { metrics, report } from "./metrics.mjs";
import { schedule } from "./backups.mjs";
import { pulsePage, publishPulse } from "./pulse.mjs";
import {
  identity,
  judgeIdentity,
  account,
  clearPersonal,
} from "./accounts.mjs";
import QRCode from "qrcode";
import { workspace, liveDecision } from "./store.mjs";
import http from "node:http";
import { randomUUID } from "node:crypto";
import { ZodError } from "zod";
import {
  organizerGate,
  host,
  port,
  origin,
  production,
  preview,
  offlineQR,
} from "./config.mjs";
import {
  headers,
  Failure,
  login,
  logout,
  authorized,
  command,
  input,
  limit,
  boardId,
} from "./security.mjs";
import {
  posterFor,
  execute,
  current,
  listEvents,
  ready,
  shutdown,
} from "./store.mjs";
import { serve } from "./assets.mjs";
import { page, publicPaths } from "./pages.mjs";
const backups = schedule(report);
function log(event, fields = {}) {
  process.stderr.write(
    JSON.stringify({ time: new Date().toISOString(), event, ...fields }) + "\n",
  );
}
const send = (res, status, obj) =>
  res
    .writeHead(status, { "Content-Type": "application/json" })
    .end(JSON.stringify(obj));
const liveShell = Buffer.from(page("/live"));
const html = (res, path, status = 200) =>
  res
    .writeHead(status, { "Content-Type": "text/html; charset=utf-8" })
    .end(path === "/live" ? liveShell : page(path));
async function handle(req, res) {
  headers(req, res);
  const url = new URL(req.url, origin);
  const path = url.pathname;
  if (
    path === "/studio" &&
    url.searchParams.get("from") === "dashboard" &&
    req.method === "GET"
  )
    return res.writeHead(302, { Location: "/#review" }).end();
  const live = path.match(
    /^\/(api\/)?live\/(pulse|tech|[a-f0-9]{48})(\/qr(?:\.svg)?)?$/,
  );
  if (live && req.method === "GET") {
    // Public HTML, polling and QR rendering have different costs. Keep each bounded.
    if (live[3]) limit(req, "live-qr", 60);
    else {
      // Cheap read paths share a short burst ceiling. Keep expensive QR work separate.
      limit(req, "live-burst", 250, 1000);
      if (live[1]) limit(req, "live-decision", 3000);
      else limit(req, "live-page", 1500);
    }
    const snapshot = await liveDecision(live[2]);
    if (live[3]) {
      const base = production || preview ? origin : "http://127.0.0.1:" + port;
      const d = snapshot.approved;
      const payload =
        pulsePage && live[2] === "pulse"
          ? pulsePage
          : offlineQR
            ? [
                "EventSync · " + snapshot.name,
                "Venue: " + d.venue,
                "Date: " + d.date,
                "Time: " + d.time + " IST",
                "Saved copy · Check for updates with the organizer.",
              ].join("\n")
            : base + "/live/" + live[2];
      if (live[3].endsWith(".svg")) {
        const svg = await QRCode.toString(payload, {
          type: "svg",
          margin: 4,
          errorCorrectionLevel: "M",
        });
        return res
          .writeHead(200, {
            "Content-Type": "image/svg+xml",
            "Content-Disposition": "attachment; filename=EventSync.svg",
          })
          .end(svg);
      }
      const image = await QRCode.toBuffer(payload, {
        width: 640,
        margin: 4,
        errorCorrectionLevel: "M",
      });
      return res
        .writeHead(200, {
          "Content-Type": "image/png",
          "Cross-Origin-Resource-Policy": "same-origin",
        })
        .end(image);
    }
    if (live[1]) return send(res, 200, snapshot);
    return html(res, "/live");
  }
  if (path === "/api" || path.startsWith("/api/")) {
    limit(req, "api", 240);
    if (path === "/api/metrics" && req.method === "GET")
      return send(res, 200, metrics(req));
    if (path === "/api/errors" && req.method === "POST") {
      limit(req, "errors", 10);
      const error = await input(req, 60);
      if (error !== "ui_failure") throw new Failure(400, "Invalid report");
      report(error);
      return send(res, 202, { ok: true });
    }
    if (path === "/api/health" && req.method === "GET") {
      limit(req, "health", 60);
      if (!(await ready())) throw new Failure(503, "Not ready");
      return send(res, 200, { status: "ok", blackboard: "ready" });
    }
    if (path === "/api/login" && organizerGate) {
      limit(req, "login", 5);
      login(req, res, await input(req));
      clearPersonal(req, res);
      return send(res, 200, { ok: true });
    }
    if (!authorized(req)) throw new Failure(401, "Sign in required");
    if (path === "/api/logout" && organizerGate && req.method === "POST") {
      if (req.headers["content-type"]?.split(";")[0] !== "application/json")
        throw new Failure(415, "JSON required");
      logout(req, res);
      clearPersonal(req, res);
      return send(res, 200, { ok: true });
    }
    if (
      [
        "/api/account",
        "/api/account/login",
        "/api/account/google/start",
        "/api/account/google",
        "/api/account/register",
        "/api/account/logout",
      ].includes(path)
    )
      return send(res, 200, await account(req, res, path));
    const user = identity(req);
    if (
      req.method === "GET" &&
      (path === "/api/current" || path === "/api/history")
    ) {
      const q = url.searchParams,
        custom = q.has("event"),
        id = q.get(custom ? "event" : "judge");
      const history = path === "/api/history";
      if (id !== null && !(custom && id === "tech")) boardId.parse(id);
      if (q.size !== Number(id !== null) + Number(history && q.has("before")))
        throw new Failure(400, "Invalid query");
      const board = current(id, custom, user);
      const { approved, revision } = board;
      if (!history) return send(res, 200, { id: board.id, revision, approved });
      const before = q.get("before") ?? String(revision);
      if (!/^[1-9]\d*$/.test(before) || Number(before) > revision)
        throw new Failure(400, "Invalid cursor");
      const items = [];
      let i = Number(before);
      while (i > 0 && items.length < 13) {
        const e = board.events[--i];
        if (e.kind === "original" || e.kind === "approval")
          items.push({
            details: e.details,
            at: e.at,
            actor: e.actor,
            source: e.source,
            reason: e.reason,
          });
      }
      const previous = items.length > 12 ? items.pop().details : null;
      return send(res, 200, {
        id: board.id,
        revision,
        items,
        previous,
        before: previous ? i + 1 : null,
      });
    }
    if (path === "/api/workspace" && req.method === "GET") {
      const id = url.searchParams.get("event");
      if (id !== null && id !== "tech") boardId.parse(id);
      return send(res, 200, await workspace(id, user));
    }
    if (path === "/api/events" && req.method === "GET")
      return send(res, 200, listEvents(user));
    if (path === "/api/poster" && req.method === "GET") {
      const image = await posterFor(
        boardId.parse(url.searchParams.get("event")),
        user,
      );
      return res
        .writeHead(200, {
          "Content-Type": "image/webp",
          "Cross-Origin-Resource-Policy": "same-origin",
        })
        .end(image);
    }
    const uploading = path === "/api/events" && req.method === "POST";
    if (!uploading && path !== "/api") throw new Failure(404, "Unknown route");
    const custom = url.searchParams.has("event");
    const id = url.searchParams.get(custom ? "event" : "judge");
    if (url.searchParams.size > (id === null ? 0 : 1))
      throw new Failure(400, "Invalid query");
    if (id !== null && !(custom && id === "tech")) boardId.parse(id);
    if (req.method === "GET") return send(res, 200, current(id, custom, user));
    if (uploading) limit(req, "upload", 12);
    const cmd = command.parse(await input(req, uploading ? 2810000 : 4096));
    if (uploading && !["create", "check"].includes(cmd.action))
      throw new Failure(400, "Creation required");
    if (["judge", "proof", "reset", "create"].includes(cmd.action))
      limit(req, "heavy", production ? 15 : 100);
    if (
      production &&
      !organizerGate &&
      (id === null || id === "tech") &&
      !["create", "judge", "proof"].includes(cmd.action)
    )
      throw new Failure(
        403,
        "This shared example is read-only. Start Judge Demo or create your own event.",
      );
    const result = await execute(
      id,
      cmd,
      custom,
      cmd.action === "judge" ? judgeIdentity(req, res) : user,
    );
    if (
      pulsePage &&
      id === null &&
      ["manage", "approve", "reset"].includes(cmd.action)
    ) {
      try {
        await publishPulse(await liveDecision("pulse"));
      } catch {
        report("attendee_update_failed");
        return send(res, 200, { ...result, publicPending: true });
      }
    }
    return send(res, 200, result);
  }
  if (!["GET", "HEAD"].includes(req.method))
    throw new Failure(405, "Method not allowed");
  if (
    path === "/" ||
    path === "/studio" ||
    path === "/checker" ||
    path === "/organizer"
  )
    return authorized(req)
      ? html(res, path)
      : res.writeHead(303, { Location: "/login" }).end();
  if (publicPaths.includes(path) || (path === "/login" && organizerGate))
    return html(res, path);
  if (path === "/robots.txt")
    return res
      .writeHead(200, { "Content-Type": "text/plain" })
      .end(
        "User-agent: *\nDisallow: /\n" +
          (production
            ? publicPaths.map((p) => "Allow: " + p + "$").join("\n") +
              "\nSitemap: " +
              origin +
              "/sitemap.xml\n"
            : ""),
      );
  if (path === "/sitemap.xml")
    return res
      .writeHead(200, { "Content-Type": "application/xml" })
      .end(
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
          (production ? publicPaths : [])
            .map((p) => "<url><loc>" + origin + p + "</loc></url>")
            .join("") +
          "</urlset>",
      );
  if (["/pilot", "/study.pdf"].includes(path) && !authorized(req))
    return res.writeHead(303, { Location: "/login" }).end();
  if (path === "/pilot") return html(res, path);
  if (path === "/demo.mp4") {
    if (!authorized(req))
      return res.writeHead(303, { Location: "/login" }).end();
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="EventSync-demo.mp4"',
    );
  }
  if (!(await serve(path, req, res))) html(res, "/404", 404);
}
function handler(req, res) {
  const requestId = randomUUID();
  res.setHeader("X-Request-ID", requestId);
  const write = req.method === "POST";
  report("requests");
  if (write && !backups.enter()) {
    res.setHeader("Retry-After", "3");
    return send(res, 503, {
      error: "Backup in progress. Try again shortly.",
      requestId,
    });
  }
  handle(req, res)
    .finally(() => {
      if (write) backups.leave();
    })
    .catch((e) => {
      const status =
        e instanceof Failure ? e.status : e instanceof ZodError ? 400 : 500;
      if (status >= 500) report("server_errors");
      if (status === 429) report("rate_limited");
      log("request_error", { status, requestId, type: e.name });
      if (res.headersSent) return res.destroy();
      if (status === 429)
        res.setHeader("Retry-After", String(e.retryAfter || 60));
      if (!req.url.startsWith("/api"))
        return html(res, status >= 500 ? "/500" : "/404", status);
      send(res, status, {
        error:
          e instanceof Failure
            ? e.message
            : status === 400
              ? "Invalid request"
              : "Service unavailable",
        requestId,
      });
    });
}
const servers = [
  [preview ? 4173 : port, host],
  ...(preview ? [[3000, "0.0.0.0"]] : []),
].map(([p, h]) =>
  http
    .createServer({ requestTimeout: 15000, headersTimeout: 10000 }, handler)
    .listen(p, h, () => log("listening", { port: p })),
);
async function stop() {
  await Promise.all(
    servers.map((server) => new Promise((resolve) => server.close(resolve))),
  );
  await backups.finish();
  await shutdown();
}
process.once("SIGTERM", stop);
process.once("SIGINT", stop);
