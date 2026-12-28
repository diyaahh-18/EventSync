import { finalizeSEO } from "./seo.mjs";
import { hostedConfig, serviceHeaders } from "../hosted/config.mjs";
import { presentation } from "../presentation.mjs";
const origin = new URL(
  process.env.SITE_ORIGIN || "https://eventsync-snowy.vercel.app",
).origin;
import { files } from "../assets.mjs";
import { mkdir, copyFile, writeFile, rm, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { welcome } from "../welcome.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const fixture = process.argv.includes("--fixture");
const out = fixture
  ? join(process.cwd(), "test-site")
  : join(root, "vercel-site", "dist");
if (!fixture) await rm(out, { recursive: true, force: true });
await mkdir(join(out, "checker"), { recursive: true });
await mkdir(join(out, "about"), { recursive: true });

const assets = {
  "foundation.css": "foundation.css",
  "mono.woff2":
    "node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2",
  "share.webp": "share.webp",
  "welcome.css": "welcome.css",
  "eventsync.svg": "eventsync.svg",
  "evidence.js": "evidence.js",
  "demo.js": "vercel-site/demo.js",
  "checker.js": "vercel-site/checker.js",
  "checker.css": "vercel-site/checker.css",
  "inter.woff2":
    "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  "fraunces.woff2":
    "node_modules/@fontsource-variable/fraunces/files/fraunces-latin-full-normal.woff2",
};
for (const [name, source] of Object.entries(assets))
  await copyFile(join(root, source), join(out, name));

const { enabled, url, key, secret } = hostedConfig();
if (enabled && process.env.VERCEL_ENV === "production") {
  // Only promote a configured deployment if its database and email provider work.
  const [db, auth, demos] = await Promise.all([
    fetch(
      url + "/rest/v1/eventsync_boards?select=id,live_hash,archived&limit=0",
      {
        headers: serviceHeaders(secret),
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      },
    ),
    fetch(url + "/auth/v1/settings", {
      headers: { apikey: key },
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    }),
    fetch(url + "/rest/v1/eventsync_demos?select=id&limit=0", {
      headers: serviceHeaders(secret),
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    }),
  ]);
  if (!demos.ok || !db.ok || !auth.ok || !(await auth.json()).external?.email)
    throw new Error(
      "Check EventSync database grants, Supabase keys and email authentication.",
    );
}
const signIn = enabled ? '<a href="/workspace">Sign in</a>' : "";
const footer = `<footer class="wrap"><a class="logo" href="/"><img src="/eventsync.svg" width="43" height="43" alt="">EventSync</a><div>${signIn}<a href="/about">About</a><a href="/checker">Invite checker</a></div></footer>`;
const memory = `<section class="memory" id="memory"><div class="wrap">
<div><div class="eyebrow">02 / Demo history</div><h2 tabindex="-1">Yesterday’s invite<br>arrives <em>today.</em></h2>
<p>A volunteer forwards the old WhatsApp invite. The approved venue stays the same.</p>
<button class="btn" id="late" disabled>Test the old invite →</button></div>
<div class="ledger"><div class="node active">Original plan<b>North Lawn</b></div>
<div class="node">Approved move<b>Awaiting change</b></div>
<div class="node">Late WhatsApp<b>Waiting for invite</b></div>
<div class="node">Current approval<b>Complete the demo above</b></div>
<output id="receipt" aria-live="polite"></output></div></div></section>
<div class="finish wrap"><h2>Check your own invite.</h2><a class="btn" href="/checker">Open checker →</a></div>`;
let home = welcome(
  presentation(
    origin,
    "/",
    "EventSync | Event announcement checker",
    "Move a festival indoors and see which posters, emails, messages and web pages need a correction.",
  ),
  false,
)
  .replace('src="/welcome.js"', 'src="/demo.js"')
  .replace(
    /<section class="memory" id="memory">[\s\S]*?<\/main>/,
    memory + "</main>",
  )
  .replace(/<footer class="wrap">[\s\S]*?<\/footer>/, footer)
  .replace(
    'href="/checker">Open workspace',
    enabled ? 'href="/workspace">Sign in' : 'href="/checker">Open checker',
  )
  .replace(
    "EventSync catches outdated details on posters, websites, WhatsApp and email.",
    "EventSync helps spot outdated details in event announcements.",
  )
  .replaceAll('href="/checker#draft"', 'href="/checker"')
  .replaceAll('href="/checker#demo"', 'href="/checker"');
await writeFile(join(out, "index.html"), home);

const shell = (
  route,
  title,
  description,
  content,
  scripts = "",
) => `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${presentation(origin, route, title + " | EventSync", description)}<link rel="icon" href="/eventsync.svg">
<link rel="stylesheet" href="/welcome.css"><link rel="stylesheet" href="/checker.css"></head>
<body class="simple"><header><div class="wrap bar"><a class="logo" href="/"><img src="/eventsync.svg" width="43" height="43" alt="">EventSync</a>
<nav class="simple-nav" aria-label="Main"><a href="/">Home</a><a href="/checker">Checker</a><a href="/about">About</a>${signIn}</nav></div></header>
<main class="wrap simple-page">${content}</main>${footer}${scripts}</body></html>`;
await writeFile(
  join(out, "checker", "index.html"),
  shell(
    "/checker",
    "Invite checker",
    "Compare a message with the approved venue, date and time in your browser.",
    `
<div class="eyebrow">Browser-only checker</div><h1>Check an invite.</h1>
<p>Enter the approved details and paste the announcement. Your text stays in this browser.</p>
<form id="checker"><fieldset><legend>Approved details</legend>
<label>Venue <input name="venue" autocomplete="off" required maxlength="80" value="Central Arena"></label>
<label>Date <input name="date" type="date" required value="2026-10-24"></label>
<label>Time <input name="time" type="time" required value="18:00"></label></fieldset>
<label>Announcement <textarea name="message" required maxlength="8000" rows="5">Pulse Fest at North Lawn on Oct 24, 2026 at 6 PM.</textarea></label>
<div id="formError" role="alert"></div><button class="btn" type="submit">Check details →</button></form>
<section id="result" aria-live="polite" hidden></section>`,
    '<script src="/evidence.js"></script><script src="/checker.js"></script>',
  ),
);
await writeFile(
  join(out, "about", "index.html"),
  shell(
    "/about",
    "About",
    "See how EventSync helps organizers catch outdated invitations before guests travel.",
    `
<div class="eyebrow">About EventSync</div><h1>Keep invites in sync.</h1>
<p>EventSync helps organizers compare event announcements with approved venue, date and time details.</p>
<p>This website offers a synthetic interactive demo and a browser-only text checker. ${enabled ? "Sign in with email and password to manage private events and review Irys Blackboard history." : "Run the server locally for organizer accounts and poster tools."}</p>
<a class="btn" href="/#how">Try the demo →</a> <a class="btn alt" href="/checker">Check an invite →</a>`,
  ),
);
await writeFile(
  join(out, "404.html"),
  shell(
    "/404",
    "Page not found",
    "This EventSync page is unavailable.",
    '<h1>Page not found</h1><p>Check the address or return to the demo.</p><a class="btn" href="/">Return home</a>',
  ),
);
await mkdir(join(out, "workspace"), { recursive: true });
let workspace = shell(
  "/workspace",
  "Organizer workspace",
  "Private organizer workspace.",
  '<h1>Workspace unavailable</h1><p>Hosted accounts have not been configured yet. You can still check an invitation without saving it.</p><a class="btn" href="/checker">Check an invite</a>',
);
if (enabled) {
  const template = await readFile(join(root, "index.html"), "utf8");
  workspace = template
    .replace("<html lang=en>", "<html lang=en data-hosted>")
    .replace(
      /<title>.*?<\/title>/,
      presentation(
        origin,
        "/workspace",
        "Your events | EventSync",
        "Sign in to verify private event announcements.",
      ) +
        '<meta name="robots" content="noindex,nofollow"><script defer src="/workspace.js"></script>',
    )
    .replace("<header>", '<body class="focused"><header>')
    .replace("href=style.css", 'href="/style.css"')
    .replaceAll("<script src=", "<script defer src=/")
    .replace("Connecting to Irys Blackboard…", "Opening workspace…");
  await copyFile(
    join(root, "vercel-site/workspace.js"),
    join(out, "workspace.js"),
  );
  for (const [url, source] of Object.entries(files)) {
    if (
      !workspace.includes(url) &&
      !url.startsWith("/ocr/") &&
      !["/scanner.js", "/zip.js", "/space.woff2"].includes(url)
    )
      continue;
    if (url.startsWith("/ocr/"))
      await mkdir(join(out, "ocr"), { recursive: true });
    await copyFile(join(root, source), join(out, url));
  }
}
await writeFile(join(out, "workspace/index.html"), workspace);

if (enabled) {
  const { execFileSync } = await import("node:child_process");
  const pages = JSON.parse(
    execFileSync(process.execPath, ["vercel-site/pages.mjs"], {
      cwd: root,
      encoding: "utf8",
      env: {
        PATH: process.env.PATH,
        PUBLIC_ORIGIN: origin,
        EVENTSYNC_SKIP_DOTENV: "1",
      },
    }),
  );
  for (const [url, source] of Object.entries(files)) {
    if (
      ![
        "/studio.js",
        "/studio.css",
        "/attend.js",
        "/verify-invite.js",
        "/guest.css",
        "/welcome.js",
        "/pilot.js",
        "/pilot.css",
        "/study.pdf",
        "/demo.mp4",
      ].includes(url)
    )
      continue;
    await copyFile(join(root, source), join(out, url));
  }
  await mkdir(join(out, "invite"), { recursive: true });
  await copyFile(
    join(out, "checker/index.html"),
    join(out, "invite/index.html"),
  );
  for (const [route, html] of Object.entries(pages)) {
    const dir = join(out, route === "/live" ? "attendee" : route);
    await mkdir(dir, { recursive: true });
    let body = html
      .replace("<html lang=en>", "<html lang=en data-hosted>")
      .replace("href=style.css", 'href="/style.css"')
      .replaceAll("<script src=" + "evidence.js", "<script src=/evidence.js")
      .replace(/<script src=([a-z0-9-]+\.js)>/g, "<script src=/$1>");
    if (route === "/" || route === "/about")
      body = body
        .replace('href="/checker">Open workspace', 'href="/workspace">Sign in')
        .replace(
          '<a href="/about"',
          '<a href="/checker">Dashboard</a><a href="/about"',
        )
        .replace(
          '<a href="/privacy">',
          '<a href="/studio">Studio</a><a href="/invite">Text checker</a><a href="/privacy">',
        );
    if (route === "/privacy")
      body = body
        .replace(
          "on the organizer’s server. Pulse Fest and TechSpark are shared synthetic events.",
          "in Supabase. Pulse Fest and TechSpark are synthetic examples scoped to a browser.",
        )
        .replace(
          "The server stores usernames and salted password hashes.",
          "Supabase Auth manages email and password credentials.",
        )
        .replace(
          "The server counts generic interface failures without collecting message bodies or screen contents.",
          "",
        );
    await writeFile(join(dir, "index.html"), body);
  }
}

await finalizeSEO({
  out,
  origin,
  enabled,
  preview: process.env.VERCEL_ENV === "preview",
});
