import { createHash, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { z } from "zod";
import { googleClientId, production, preview } from "./config.mjs";
import { Failure } from "./security.mjs";

const keys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
  { timeoutDuration: 6000 },
);
const secure = production || preview;
const cookieName = (secure ? "__Host-" : "") + "es-google";
const cookiePattern = new RegExp(
  "(?:^|; *)" + cookieName + "=([a-f0-9]{64})(?:;|$)",
);
const pending = new Map();
const lifetime = 300;
const random = () => randomBytes(32).toString("hex");
const readCookie = (req) => req.headers.cookie?.match(cookiePattern)?.[1];
const writeCookie = (res, value, age) =>
  res.appendHeader(
    "Set-Cookie",
    cookieName +
      "=" +
      value +
      "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
      age +
      (secure ? "; Secure" : ""),
  );
setInterval(() => {
  for (const [id, entry] of pending)
    if (entry.until <= Date.now()) pending.delete(id);
}, 60000).unref();

export function cancelGoogle(req, res) {
  const id = readCookie(req);
  if (!id) return;
  pending.delete(id);
  writeCookie(res, "", 0);
}

export function beginGoogle(req, res) {
  if (!googleClientId)
    throw new Failure(404, "Google sign-in is not configured.");
  pending.delete(readCookie(req));
  if (pending.size >= 10000) throw new Failure(503, "Please retry later.");
  const id = random(),
    nonce = random();
  pending.set(id, { nonce, until: Date.now() + lifetime * 1000 });
  writeCookie(res, id, lifetime);
  return { clientId: googleClientId, nonce };
}

const submission = z
  .object({ credential: z.string().min(1).max(8192) })
  .strict();
const claims = z.object({
  email: z.string().email().max(254),
  email_verified: z.literal(true),
  sub: z.string().min(1).max(255),
  nonce: z.string(),
  azp: z.string().optional(),
});

export async function verifyGoogle(req, res, body) {
  if (!googleClientId)
    throw new Failure(404, "Google sign-in is not configured.");
  const { credential } = submission.parse(body);
  const challenge = pending.get(readCookie(req));
  // Consume before awaiting public keys so concurrent replays cannot both succeed.
  cancelGoogle(req, res);
  if (!challenge || challenge.until <= Date.now())
    throw new Failure(401, "Google sign-in expired. Please try again.");
  let payload;
  try {
    ({ payload } = await jwtVerify(credential, keys, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: googleClientId,
      algorithms: ["RS256"],
      requiredClaims: ["iat", "exp", "sub", "nonce"],
      maxTokenAge: "5m",
      clockTolerance: 10,
    }));
  } catch (error) {
    if (
      error instanceof TypeError ||
      ["ERR_JWKS_TIMEOUT", "ERR_JOSE_GENERIC", "ERR_JWKS_INVALID"].includes(
        error.code,
      )
    )
      throw new Failure(
        503,
        "Google could not be reached. Please retry shortly.",
      );
  }
  const result = claims.safeParse(payload);
  if (
    !result.success ||
    payload.aud !== googleClientId ||
    (payload.azp !== undefined && payload.azp !== googleClientId) ||
    payload.nonce !== challenge.nonce
  )
    throw new Failure(
      401,
      "Google sign-in could not be verified. Please try again.",
    );
  // The subject is stable even if the email changes. Never match a local username.
  const digest = createHash("sha256")
    .update("eventsync:google:" + payload.sub)
    .digest("hex");
  return {
    id: "google:" + digest,
    username: "Google organizer",
    email: payload.email,
  };
}
