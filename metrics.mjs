import { timingSafeEqual } from "node:crypto";
import { Failure } from "./security.mjs";
const token = process.env.METRICS_TOKEN;
if (token && !/^[a-f0-9]{64}$/i.test(token))
  throw Error("Invalid METRICS_TOKEN");
const counts = {
  requests: 0,
  server_errors: 0,
  rate_limited: 0,
  ui_failure: 0,
  backup_ok: 0,
  backup_failed: 0,
  attendee_update_failed: 0,
};
let lastBackup;
export function report(event) {
  counts[event]++;
  if (event === "backup_ok") lastBackup = new Date().toISOString();
  if (!["requests", "server_errors", "rate_limited"].includes(event))
    process.stderr.write(
      JSON.stringify({ event, time: new Date().toISOString() }) + "\n",
    );
}
export function metrics(req) {
  const auth = Buffer.from(req.headers.authorization || "");
  const expected = Buffer.from("Bearer " + token);
  if (
    !token ||
    auth.length !== expected.length ||
    !timingSafeEqual(auth, expected)
  )
    throw new Failure(404, "Unknown route");
  return {
    uptimeSeconds: Math.floor(process.uptime()),
    ...counts,
    backupsEnabled: Boolean(process.env.BACKUP_DIR),
    lastBackup: lastBackup || null,
  };
}
