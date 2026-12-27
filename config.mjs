import fs from "node:fs";
import path from "node:path";
if (process.env.EVENTSYNC_SKIP_DOTENV !== "1" && fs.existsSync(".env"))
  process.loadEnvFile(".env");
const env = process.env;
export const production = env.NODE_ENV === "production";
export const organizerGate = production && env.ACCESS_MODE !== "personal";
if (production && !["personal", "gated"].includes(env.ACCESS_MODE || "gated"))
  throw Error("Invalid ACCESS_MODE");
export const port = Number(env.PORT || 4173);
export const host = env.HOST || "127.0.0.1";
export const preview = !production && process.argv.includes("--preview");
export const offlineQR = preview || env.OFFLINE_QR === "1";
export const origin = env.PUBLIC_ORIGIN || "http://127.0.0.1:" + port;
export const contact = env.CONTACT_EMAIL || "";
export const ttl = Number(env.DEMO_TTL_MINUTES || 60);
if (!Number.isInteger(ttl) || ttl < 1 || ttl > 1440)
  throw Error("Invalid demo TTL");
export const data = path.resolve(env.DATA_DIR || ".");
if (
  !Number.isInteger(port) ||
  port < 1 ||
  port > 65535 ||
  new URL(origin).origin !== origin ||
  !/^https?:/.test(origin)
)
  throw Error("Invalid port or origin");
if (contact && !/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(contact))
  throw Error("Invalid contact");
if (
  production &&
  (!origin.startsWith("https://") ||
    !contact ||
    (organizerGate && !/^\S{32,256}$/.test(env.ORGANIZER_PASSWORD || "")))
)
  throw Error(
    "Configure HTTPS origin, contact and access mode or organizer secret",
  );
if (!production && host !== "127.0.0.1")
  throw Error("Development requires loopback");

export const googleClientId = env.GOOGLE_CLIENT_ID?.trim() || "";
if (
  googleClientId &&
  !/^[0-9]+-[a-z0-9_-]+\.apps\.googleusercontent\.com$/i.test(googleClientId)
)
  throw Error("GOOGLE_CLIENT_ID must be a Google OAuth Web client ID");
