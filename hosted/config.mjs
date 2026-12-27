// Server and build use only. Never serialize credentials into browser assets.
export function hostedConfig(env = process.env) {
  const url = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || "")
    .trim()
    .replace(/\/$/, "");
  const key = (
    env.SUPABASE_PUBLISHABLE_KEY ||
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    env.SUPABASE_ANON_KEY ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    ""
  ).trim();
  const secret = (
    env.SUPABASE_SECRET_KEY ||
    env.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  ).trim();
  const enabled = Boolean(
    /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) &&
    key &&
    secret &&
    key !== secret &&
    !key.startsWith("sb_secret_"),
  );
  return { url, key, secret, enabled };
}

export function serviceHeaders(secret) {
  return {
    apikey: secret,
    ...(secret.startsWith("eyJ") ? { Authorization: "Bearer " + secret } : {}),
  };
}
