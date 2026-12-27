import { sign } from "node:crypto";
import { readFile } from "node:fs/promises";
import { preview, data } from "./config.mjs";
import { existsSync } from "node:fs";
import { join } from "node:path";

const key = join(data, ".runtime", "pulse.pem");
const replica = process.env.SYNTHETIC_PULSE_ORIGIN || "";
export const pulsePage =
  preview &&
  process.env.PUBLISH_SYNTHETIC_PULSE === "1" &&
  existsSync(key) &&
  /^https:\/\/[a-z0-9.-]+$/i.test(replica)
    ? replica + "/"
    : "";
export async function publishPulse(snapshot) {
  if (!pulsePage) return;
  const {
    name,
    approved: { venue, date, time },
    approvedAt,
    verifiedAt,
  } = snapshot;
  const body = JSON.stringify({
    name,
    approved: { venue, date, time },
    approvedAt,
    verifiedAt,
  });
  const signature = sign(null, Buffer.from(body), await readFile(key)).toString(
    "base64",
  );
  const result = await fetch(pulsePage + "api/live/pulse", {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json", "X-Approval": signature },
    body,
    signal: AbortSignal.timeout(8000),
  });
  if (!result.ok) throw Error("Attendee update failed " + result.status);
  const remote = await result.json();
  if (
    remote.approvedAt !== approvedAt ||
    remote.name !== name ||
    remote.approved.venue !== venue ||
    remote.approved.date !== date ||
    remote.approved.time !== time
  )
    throw Error("Approval mismatch");
}
