import { mkdir, copyFile, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { welcome } from "../welcome.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const out = join(root, "vercel-site", "dist");
await rm(out, { recursive: true, force: true });
await mkdir(join(out, "checker"), { recursive: true });
await mkdir(join(out, "about"), { recursive: true });

const assets = {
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

const footer = `<footer class="wrap"><a class="logo" href="/"><img src="/eventsync.svg" width="43" height="43" alt="">EventSync</a><div><a href="/about">About</a><a href="/checker">Invite checker</a></div></footer>`;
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
  '<title>EventSync | Event announcement checker</title><meta name="description" content="Try EventSync’s interactive event announcement demo and check invite details locally.">',
  false,
)
  .replace('src="/welcome.js"', 'src="/demo.js"')
  .replace(
    /<section class="memory" id="memory">[\s\S]*?<\/main>/,
    memory + "</main>",
  )
  .replace(/<footer class="wrap">[\s\S]*?<\/footer>/, footer)
  .replace("Open workspace", "Open checker")
  .replace(
    "EventSync catches outdated details on posters, websites, WhatsApp and email.",
    "EventSync helps spot outdated details in event announcements.",
  )
  .replaceAll('href="/checker#draft"', 'href="/checker"')
  .replaceAll('href="/checker#demo"', 'href="/checker"');
await writeFile(join(out, "index.html"), home);

const shell = (
  title,
  content,
  scripts = "",
) => `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} | EventSync</title><link rel="icon" href="/eventsync.svg">
<link rel="stylesheet" href="/welcome.css"><link rel="stylesheet" href="/checker.css"></head>
<body><header><div class="wrap bar"><a class="logo" href="/"><img src="/eventsync.svg" width="43" height="43" alt="">EventSync</a>
<nav class="simple-nav"><a href="/">Home</a><a href="/checker">Checker</a><a href="/about">About</a></nav></div></header>
<main class="wrap simple-page">${content}</main>${footer}${scripts}</body></html>`;
await writeFile(
  join(out, "checker", "index.html"),
  shell(
    "Invite checker",
    `
<div class="eyebrow">Browser-only checker</div><h1>Check an invite.</h1>
<p>Enter the approved details and paste the announcement. Your text stays in this browser.</p>
<form id="checker"><fieldset><legend>Approved details</legend>
<label>Venue <input name="venue" required maxlength="80" value="Central Arena"></label>
<label>Date <input name="date" type="date" required value="2026-10-24"></label>
<label>Time <input name="time" type="time" required value="18:00"></label></fieldset>
<label>Announcement <textarea name="message" required maxlength="8000" rows="5">Pulse Fest at North Lawn on Oct 24, 2026 at 6 PM.</textarea></label>
<button class="btn" type="submit">Check details →</button></form>
<section id="result" aria-live="polite" hidden></section>`,
    '<script src="/evidence.js"></script><script src="/checker.js"></script>',
  ),
);
await writeFile(
  join(out, "about", "index.html"),
  shell(
    "About",
    `
<div class="eyebrow">About EventSync</div><h1>Keep invites in sync.</h1>
<p>EventSync helps organizers compare event announcements with approved venue, date and time details.</p>
<p>This website offers a synthetic interactive demo and a browser-only text checker. The full organizer workspace, persistent Irys history, accounts and poster tools are available in the locally hosted server version.</p>
<a class="btn" href="/#how">Try the demo →</a> <a class="btn alt" href="/checker">Check an invite →</a>`,
  ),
);
console.log("Built static EventSync site in", out);
