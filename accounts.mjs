import { randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { data, production, preview, googleClientId } from "./config.mjs";
import { Failure, limit, input } from "./security.mjs";
import { beginGoogle, verifyGoogle, cancelGoogle } from "./google.mjs";
const dir = path.join(data, ".board.accounts");
const derive = promisify(scrypt);
const credentials = z
  .object({
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9][a-z0-9_-]{2,31}$/),
    password: z.string().min(12).max(128),
  })
  .strict();
const recordPath = (name) => path.join(dir, name + ".json");
let hashing = 0;
async function hash(password, salt) {
  if (hashing >= 3) throw new Failure(503, "Please retry shortly.");
  hashing++;
  try {
    return await derive(password, salt, 64, {
      N: 32768,
      r: 8,
      p: 3,
      maxmem: 64 * 1024 * 1024,
    });
  } finally {
    hashing--;
  }
}
export async function registerAccount(body) {
  const { username, password } = credentials.parse(body);
  const id = randomUUID(),
    salt = randomBytes(24).toString("hex");
  const digest = (await hash(password, salt)).toString("hex");
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  try {
    await fs.writeFile(
      recordPath(username),
      JSON.stringify({ id, salt, digest }),
      { flag: "wx", mode: 0o600 },
    );
  } catch (e) {
    if (e.code === "EEXIST")
      throw new Failure(409, "Username unavailable. Try another or sign in.");
    throw e;
  }
  return { id, username };
}
async function authenticate(body) {
  const { username, password } = credentials.parse(body);
  let saved;
  try {
    saved = JSON.parse(await fs.readFile(recordPath(username), "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  const check = await hash(password, saved?.salt ?? randomBytes(24));
  if (!saved || !timingSafeEqual(check, Buffer.from(saved.digest, "hex")))
    throw new Failure(401, "Incorrect username or password.");
  return { id: saved.id, username };
}
const sessions = new Map();
const secure = production || preview;
const name = secure ? "__Host-es-personal" : "es-personal";
const cookiePattern = new RegExp("(?:^|; *)" + name + "=([a-f0-9]{64})(?:;|$)");
const key = (req) => req.headers.cookie?.match(cookiePattern)?.[1];
const lifetime = 3600;
function setCookie(res, value, age) {
  const header =
    name +
    "=" +
    value +
    "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
    age +
    (secure ? "; Secure" : "");
  res.appendHeader("Set-Cookie", header);
}
export function clearPersonal(req, res) {
  cancelGoogle(req, res);
  sessions.delete(key(req));
  setCookie(res, "", 0);
}
function issue(req, res, user) {
  if (sessions.size >= 10000) throw new Failure(503, "Please retry later.");
  sessions.delete(key(req));
  const token = randomBytes(32).toString("hex");
  const session = {
    ...user,
    scope: randomUUID(),
    until: Date.now() + lifetime * 1000,
  };
  sessions.set(token, session);
  setCookie(res, token, lifetime);
  return session;
}
export function identity(req) {
  const session = sessions.get(key(req));
  return session?.until > Date.now() ? session : null;
}
export function judgeIdentity(req, res) {
  return identity(req) ?? issue(req, res, {});
}
setInterval(() => {
  for (const [token, user] of sessions)
    if (user.until <= Date.now()) sessions.delete(token);
}, 60000).unref();
export async function account(req, res, route) {
  if (route === "/api/account" && req.method === "GET") {
    const session = identity(req);
    return {
      username: session?.email ?? session?.username ?? null,
      googleEnabled: Boolean(googleClientId),
      googleSetup: !production && !googleClientId,
      expires: session?.until ?? null,
    };
  }
  if (route === "/api/account/google/start") {
    limit(req, "google-start", 24);
    z.object({})
      .strict()
      .parse(await input(req));
    return beginGoogle(req, res);
  }
  if (route === "/api/account/google") {
    limit(req, "personal", 12);
    const user = await verifyGoogle(req, res, await input(req, 9000));
    issue(req, res, user);
    return { username: user.email };
  }
  const body = await input(req);
  if (route === "/api/account/logout") {
    clearPersonal(req, res);
    return { ok: true };
  }
  limit(req, "personal", 12);
  const user =
    route === "/api/account/register"
      ? await registerAccount(body)
      : await authenticate(body);
  cancelGoogle(req, res);
  issue(req, res, user);
  return { username: user.username };
}
