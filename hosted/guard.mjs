import { createHmac } from "node:crypto";
import { z } from "zod";

// Only inspect claims after Supabase has authenticated the exact token.
export function guardFor({ checked, json, secret, fail }) {
  return async (limits, token = null, user = null, recovery = false) => {
    const buckets = limits.map(([value, cap]) => ({
      key: createHmac("sha256", secret)
        .update("limit:" + value)
        .digest("hex"),
      cap,
    }));
    let sid = null;
    if (user) {
      let claims;
      try {
        claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url"));
      } catch {
        fail(401, "Please sign in again.");
      }
      sid = claims.session_id;
      if (
        !z.uuid().safeParse(sid).success ||
        !z.uuid().safeParse(user.id).success ||
        (recovery &&
          !claims.amr?.some(
            (a) => a.method === "otp" || a.method === "recovery",
          ))
      )
        fail(401, "Request a new link and try again.");
    }
    const resp = await checked(
      "/rest/v1/rpc/eventsync_guard",
      json("POST", { buckets, sid, uid: user?.id ?? null, recovery }),
    );
    const status = await resp.json();
    if (status === 429) fail(429, "Too many requests. Try again in a minute.");
    if (status === 401) return false;
    if (status !== 200) throw Error("Session check unavailable");
    return true;
  };
}
