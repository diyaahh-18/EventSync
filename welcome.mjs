const icons = {
  arrow: "M4 12h16m-7-7 7 7-7 7",
  play: "M6 4 20 12 6 20Z",
  check: "m5 12 4 4 10-10",
  pin: "M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1116 0 M15 10a3 3 0 11-6 0 3 3 0 016 0",
  scan: "M3 8V4h5m8 0h5v4M3 16v4h5m8 0h5v-4M2 12h20M8 8h8M8 16h6",
  file: "M14 2H5v20h14V7l-5-5v6h5M8 12h8m-8 4h5",
  send: "M12 2v14m-6-6 6 6 6-6M3 16v5h18v-5",
  replay: "M3 4v6h6M3 10A9 9 0 112 15",
  menu: "M3 7h18M3 17h18",
};
const icon = (k) =>
  `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[k]}"/></svg>`;
const brand =
  '<a href="/" class="logo"><img src="/eventsync.svg" width="43" height="43" alt="">EventSync</a>';
const landscape = `<svg class="scene" viewBox="0 0 380 420" aria-hidden="true">
<defs>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#f56c71"/><stop offset=".57" stop-color="#ffb671"/><stop offset="1" stop-color="#ffe29b"/></linearGradient>
<filter id="grain"><feTurbulence baseFrequency=".51" numOctaves="3" stitchTiles="stitch"/></filter>
<path id="fir" d="M0 0-6 19-3 18-11 34-6 32-15 49-9 47-20 68H20L9 47 15 49 6 32 11 34 3 18 6 19Z"/>
</defs>
<path fill="url(#sky)" d="M0 0h380v420H0z"/>
<circle cx="226" cy="252" r="82" fill="#ffebae"/>
<path fill="#fb8862" d="M0 234 50 207 107 246 143 231 218 274 275 247 380 199V420H0Z"/>
<path fill="#df505b" d="M0 219 Q65 227 139 282T380 251V420H0Z"/>
<path fill="#ad335b" d="M380 222Q342 259 255 279T75 346H380Z"/>
<path fill="#742651" d="M0 265Q70 272 138 313T380 305V420H0Z"/>
<path fill="#391a3e" d="M0 327Q144 422 380 287V420H0Z"/>
<g fill="#391a3e">${Array.from({ length: 64 }, (_, i) => `<use href="#fir" transform="translate(${i * 6} ${276 + Math.sin((i / 20) * Math.PI) * 8 + 65 * Math.sin((i / 64) * Math.PI) - i * 0.46 + 22 * Math.sin(i * 37)}) scale(${0.55 + Math.abs(i - 30) / 32})"/>`).join("")}</g>
<path stroke="#542044" stroke-width="3" fill="none" d="M54 166q11 1 16 9 2-10 13-15m-3 30q8 0 11 5 3-7 10-9m-62-35q6 0 10 5 3-7 9-9"/>
<rect width="100%" height="100%" filter="url(#grain)" opacity=".22" class="grain"/>
</svg>`;
const art = `<div class="art" aria-label="Example of a venue correction for Pulse Fest">
<svg class="orbit" viewBox="0 0 600 560" aria-hidden="true"><ellipse cx="298" cy="288" rx="305" ry="159" fill="none" stroke="#d8928a" stroke-width="1.5" stroke-dasharray="6 8" transform="rotate(-28 298 288)"/>
<path fill="#c0325c" d="M90 49q0 32 26 32-26 0-26 32 0-32-26-32 26 0 26-32M535 352q0 26 20 26-20 0-20 26 0-26-20-26 20 0 20-26"/><path fill="#fb8858" d="M120 34q0 17 15 17-15 0-15 17 0-17-15-17 15 0 15-17M486 444q0 19 17 19-17 0-17 19 0-19-17-19 17 0 17-19"/></svg>
<div class="ticket">${landscape}<div class="print"><small>WESTBRIDGE COLLEGE</small><strong>Pulse Fest</strong><small>OCT 24 &nbsp; ✦ &nbsp; 2026 &nbsp; ✦ &nbsp; 6 PM</small></div>
<div class="stub"><small>ADMIT ONE</small><div class="code"></div></div></div>
<div class="notice"><span>${icon("pin")}</span><div><small>Venue changed</small><del>North Lawn</del><b>Central Arena</b></div></div>
<div class="done"><span>${icon("check")}</span>4 corrections ready</div></div>`;
const channels = [
  [
    "Instagram",
    "M7 3H17Q21 3 21 7V17Q21 21 17 21H7Q3 21 3 17V7Q3 3 7 3M16 12a4 4 0 11-8 0 4 4 0 018 0M17 7h.1",
    "Pulse Fest",
    "Oct 24 • 6 PM",
  ],
  [
    "Website",
    "M22 12a10 10 0 11-20 0 10 10 0 0120 0M2 12h20M12 2q9 10 0 20-9-10 0-20",
    "Festival guide",
    "Gates open at 6 PM",
  ],
  [
    "WhatsApp",
    "M4 17a10 10 0 118 5q-3 0-5-1l-5 1zM8 8q0 7 8 8l1-2-3-1-1 1-3-3 1-1-1-3z",
    "See you tonight!",
    "Meet us at 6 PM",
  ],
  [
    "Email",
    "M2 5h20v14H2ZM2 6l10 8L22 6",
    "Your festival pass",
    "Oct 24 at 6 PM",
  ],
];
const story = `<section id="how" class="story"><div class="wrap">
<div class="chapter"><div><div class="eyebrow">01 / Pulse Fest · Synthetic demo</div>
<h2 id="summary" tabindex="-1">Four invites. One venue.</h2></div>
<button class="btn" id="action">Move to Central Arena ${icon("arrow")}</button></div>
<p id="explain">Rain is coming. Move the festival indoors and watch what happens to the four announcements.</p>
<div class="channels">${channels
  .map(
    (
      [name, path, title, copy],
      i,
    ) => `<article class="sample s${i}"><div class="line"><svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>${name}</div>
<div class="preview"><div><strong>${title}</strong>${copy}<b>North Lawn</b></div></div>
<div class="state">Matches approval</div></article>`,
  )
  .join("")}</div>
<div class="footnote"><span>Only the demo copies change. Nothing is sent.</span><button class="reset" disabled>${icon("replay")} Reset demo</button></div>
</div></section>
<section class="memory" id="memory"><div class="wrap">
<div><div class="eyebrow">02 / Irys Blackboard</div><h2 tabindex="-1">Yesterday’s invite<br>arrives <em>today.</em></h2><p>A volunteer forwards the old WhatsApp invite. Can it undo the organizer’s decision?</p>
<button class="btn" id="late" disabled>Test the old invite ${icon("arrow")}</button>
</div><div class="ledger"><div class="node active">Original plan<b>North Lawn</b></div><div class="node">Approved move<b>Awaiting change</b></div><div class="node">Late WhatsApp<b>Waiting for invite</b></div><div class="node">Fresh Irys read<b>Complete the demo above</b></div><output id="receipt"></output><a hidden id="aiNext" href="/checker#ai">Try the AI wording check →</a></div>
</div></section>
<div class="finish wrap"><h2>Check your own invite.</h2><a class="btn" href="/checker#draft">Open checker ${icon("arrow")}</a><a class="btn alt" href="/checker#demo">Judge demo</a></div>`;

const cta = `<a class="btn" href="/checker">Open workspace ${icon("arrow")}</a>`;
export function welcome(meta, about) {
  return `<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">${meta}
<link rel="preload" href="/fraunces.woff2" as="font" type="font/woff2" crossorigin><link rel="icon" href="/eventsync.svg"><link rel=stylesheet href="/welcome.css"><script src="/welcome.js" defer></script></head><body>
<header><div class="wrap bar">${brand}<button aria-label="Toggle navigation" aria-controls="nav" aria-expanded="false">${icon("menu")}</button>
<nav id="nav"><a href="/" ${about ? "" : 'aria-current="page"'}>Home</a><a href="/#how">How it works</a><a href="/about" ${about ? 'aria-current="page"' : ""}>About</a></nav>${cta}</div></header>
<main><div class="wrap hero"><div class="intro">
${
  about
    ? `<div class="eyebrow">About EventSync</div><h1>The venue moved.<br><em>Who knows?</em></h1><p>Rain moves a college festival indoors. The team updates the website, but yesterday’s poster is still circulating in the group chat. Students head to the wrong gate.</p><p>We built EventSync to help organizers catch that mismatch before anyone leaves home.</p>${cta}`
    : `<div class="eyebrow">Event announcement checker</div><h1 class="lead">The venue<br>changed.<br><em>Did every invite?</em></h1>
<p>EventSync catches outdated details on posters, websites, WhatsApp and email. Try moving Pulse Fest indoors.</p>
<div class="buttons"><button id="move" class="btn">${icon("pin")} Move to Central Arena</button><a class="btn alt" href="/checker#draft">Check an invite ${icon("arrow")}</a></div>`
}
</div>${about ? art : art.replace("Venue changed</small><del>North Lawn</del><b>Central Arena</b>", "Approved venue</small><del hidden>North Lawn</del><b>North Lawn</b>").replace("4 corrections ready", "<b>4 invites match</b>")}</div>
${about ? "" : '<div role="status" id="feedback"></div>'}
${
  about
    ? `
<section id="how"><div class="wrap"><h2>${about ? "What you can trust" : "How it works"}</h2><div class="steps">
${[
  [
    "file",
    "One approved record",
    "Irys Blackboard stores the organizer’s approved details and change history. A late invite can flag a conflict, but it cannot change the decision.",
  ],
  [
    "scan",
    "Private by default",
    "Poster text is read in your browser. Saving a check stores detected details and any resized poster. Personal events stay private unless you enable an attendee link for the schedule.",
  ],
  [
    "check",
    "You control publishing",
    "A download creates drafts. Only a fresh check can verify an updated announcement. EventSync never sends messages or monitors your accounts.",
  ],
]
  .map(
    ([i, title, desc], n) =>
      `<article><div class="symbol">${icon(i)}</div><div><small>0${n + 1}</small><h3>${title}</h3><p>${desc}</p></div></article>`,
  )
  .join("")}
</div></div></section>`
    : story
}</main>
<footer class="wrap">${brand}<div><a href="/about">About</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/contact">Contact</a></div></footer></body></html>`;
}
