import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { isIP } from "node:net";
import {
  organizerGate,
  production,
  origin,
  googleClientId,
} from "./config.mjs";
export const details = z
  .object({
    venue: z
      .string()
      .trim()
      .min(1)
      .max(60)
      .regex(/^[^\p{Cc}\p{Cf}<>]+$/u),
    date: z.string().date(),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  })
  .strict();
const plain = (length) =>
  z
    .string()
    .trim()
    .max(length)
    .regex(/^[^\p{Cc}\p{Cf}<>]*$/u);
export const samples = z
  .object({
    venue: details.shape.venue.optional(),
    time: plain(60).optional(),
    date: plain(60).optional(),
  })
  .strict();
const poster = z.string().min(40).max(2800000).optional();
export const profile = z
  .object({
    name: plain(50).min(1),
    organizer: plain(60).min(1),
    description: plain(250),
    contact: plain(100),
  })
  .strict();
export const boardId = z.string().regex(/^[a-f0-9]{8}$/);
const base = { id: boardId, revision: z.number().int().positive() };
export const command = z.discriminatedUnion("action", [
  z
    .object({
      ...base,
      action: z.literal("check"),
      index: z.number().int().min(0).max(3),
      samples,
      poster,
    })
    .strict(),
  z
    .object({
      ...base,
      action: z.literal("create"),
      profile,
      details,
      poster,
      samples: samples.optional(),
    })
    .strict(),
  z
    .object({
      ...base,
      action: z.literal("manage"),
      profile,
      details,
      reason: plain(160).optional(),
    })
    .strict(),
  z
    .object({
      ...base,
      action: z.literal("copy"),
      index: z.number().int().min(0).max(3),
      details,
    })
    .strict(),
  ...[
    "share",
    "unshare",
    "archive",
    "restore",
    "all",
    "reset",
    "late",
    "proof",
  ].map((action) => z.object({ ...base, action: z.literal(action) }).strict()),
  z
    .object({
      ...base,
      action: z.literal("judge"),
      scenario: z.enum(["venue", "date", "time"]).optional(),
    })
    .strict(),
  z.object({ ...base, action: z.literal("approve"), details }).strict(),
  z
    .object({
      ...base,
      action: z.literal("fix"),
      index: z.number().int().min(0).max(3),
    })
    .strict(),
]);
export class Failure extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
// Google Identity Services injects a button stylesheet and an SVG clip path.
// Allow only those styles on sign-in pages. Keep arbitrary inline CSS blocked.
const googleButtonStyles =
  " https://accounts.google.com/gsi/style 'sha256-88QphsXJQwxKP9xXR175ZSMzpaq6Swzj9u3QQ+G2Wig='" +
  "; style-src-attr 'unsafe-hashes' 'sha256-qhuPdMIyitsie5l+rVqi1rLMM5kKX8GH2i6ece7IvkY='";
const headerSets = new Map();
export function headers(req, res) {
  const google =
    googleClientId &&
    ["/organizer", "/checker"].includes(req.url.split("?")[0]);
  const gis = google ? " https://accounts.google.com/gsi/" : "";
  const worker = req.url.startsWith("/ocr/");
  const variant = (google ? 2 : 0) + Number(worker);
  if (!headerSets.has(variant))
    headerSets.set(
      variant,
      Object.entries({
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Referrer-Policy": google ? "strict-origin" : "no-referrer",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
        "Content-Security-Policy":
          "default-src 'none'; script-src 'self'" +
          (google ? " https://accounts.google.com/gsi/client" : "") +
          (worker ? " 'wasm-unsafe-eval'" : "") +
          "; font-src 'self'; style-src 'self'" +
          (google ? googleButtonStyles : "") +
          "; img-src 'self' blob: data:; connect-src 'self'" +
          gis +
          (google ? "; frame-src" + gis : "") +
          "; worker-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
        "Cross-Origin-Opener-Policy": google
          ? "same-origin-allow-popups"
          : "same-origin",
        ...(production
          ? { "Strict-Transport-Security": "max-age=31536000" }
          : {}),
      }),
    );
  for (const [name, value] of headerSets.get(variant))
    res.setHeader(name, value);
  if (
    req.headers.origin &&
    req.headers.origin !== origin &&
    (production ||
      !["http://" + req.headers.host, "https://" + req.headers.host].includes(
        req.headers.origin,
      ))
  )
    throw new Failure(403, "Origin denied");
  if (production && req.method === "POST" && req.headers.origin !== origin)
    throw new Failure(403, "Origin required");
}
const sessions = new Map(),
  limits = new Map();
const cookie = "__Host-eventsync";
const token = (req) =>
  req.headers.cookie?.match(
    /(?:^|; *)__Host-eventsync=([a-f0-9]{64})(?:;|$)/,
  )?.[1];
setInterval(() => {
  for (const map of [sessions, limits])
    for (const [k, v] of map) if (v.until <= Date.now()) map.delete(k);
}, 60000).unref();
export function limit(req, key, max, windowMs = 60000) {
  const ip = req.headers["x-real-ip"];
  const id =
    key +
    ":" +
    (process.env.TRUST_PROXY === "1" && typeof ip === "string" && isIP(ip)
      ? ip
      : req.socket.remoteAddress);
  let entry = limits.get(id);
  if (!entry || entry.until <= Date.now()) {
    if (limits.size > 10000) throw new Failure(503, "Server busy");
    limits.set(id, (entry = { count: 0, until: Date.now() + windowMs }));
  }
  if (++entry.count > max) {
    const error = new Failure(429, "Too many requests. Please retry shortly.");
    error.retryAfter = Math.max(
      1,
      Math.ceil((entry.until - Date.now()) / 1000),
    );
    throw error;
  }
}
export function authorized(req) {
  return !organizerGate || sessions.get(token(req))?.until > Date.now();
}
const digest = (s) => createHash("sha256").update(s).digest();
export function login(req, res, body) {
  const input = z
    .object({ password: z.string().min(1).max(256) })
    .strict()
    .parse(body);
  if (
    !production ||
    !timingSafeEqual(
      digest(input.password),
      digest(process.env.ORGANIZER_PASSWORD),
    )
  )
    throw new Failure(401, "Sign-in failed.");
  const id = randomBytes(32).toString("hex");
  sessions.delete(token(req));
  sessions.set(id, { until: Date.now() + 3600000 });
  res.setHeader(
    "Set-Cookie",
    cookie +
      "=" +
      id +
      "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=3600",
  );
}
export function logout(req, res) {
  sessions.delete(token(req));
  res.setHeader(
    "Set-Cookie",
    cookie + "=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0",
  );
}
export async function input(req, max = 4096) {
  if (req.method !== "POST") throw new Failure(405, "POST required");
  if (req.headers["content-type"]?.split(";")[0] !== "application/json")
    throw new Failure(415, "JSON required");
  const parts = [];
  let size = 0;
  for await (const chunk of req) {
    if ((size += chunk.length) > max)
      throw new Failure(413, "Request too large");
    parts.push(chunk);
  }
  try {
    return JSON.parse(
      new TextDecoder("utf8", { fatal: true }).decode(Buffer.concat(parts)),
    );
  } catch {
    throw new Failure(400, "Invalid JSON");
  }
}
