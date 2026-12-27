import { presentation } from "./presentation.mjs";
import { welcome } from "./welcome.mjs";
import { pulsePage } from "./pulse.mjs";
import { readFile } from "node:fs/promises";
import {
  organizerGate,
  origin,
  contact,
  production,
  offlineQR,
} from "./config.mjs";
const dashboard = await readFile("index.html", "utf8");
const pilot = await readFile("pilot.html", "utf8");
const description =
  "Review event announcements, spot outdated details and verify organizer decisions with EventSync.";
const pages = {
  "/": ["Check every event announcement", ""],
  "/organizer": ["Organizer dashboard", ""],
  "/pilot": ["Campus study", ""],
  "/live": ["Live event details", ""],
  "/about": ["About", ""],
  "/privacy": [
    "Privacy policy",
    "EventSync stores event details, decisions and local corrections on the organizer’s server. Pulse Fest and TechSpark are shared synthetic events. Personal events and saved posters are restricted to their creator’s account. If you enable Live, anyone with the link can see the event name, approved venue, date, time and approval timestamp until you revoke access. Judge demos are tied to the session that started them. The server stores usernames and salted password hashes for password accounts. When Google sign-in is enabled, opening the sign-in dialog loads Google Identity Services. If you choose Google, the server verifies your identity, keeps your email in the session and uses a hashed Google account identifier for event ownership. Your email is excluded from the board history. Sign-in cookies expire after one hour. Drafts and full OCR text stay in your browser. Saving a channel check records the detected event details, matching text fragments, check time and organizer on the private board. Saving a poster also stores its resized image. The server counts generic interface failures without collecting message bodies or screen contents. No third-party analytics are enabled. Boards remain until the operator removes them. Contact the operator to request access or deletion.",
  ],
  "/terms": [
    "Terms of service",
    "Use this demonstration with synthetic data only. Upload only material you may use. Review all OCR, suggested corrections and downloads before relying on them. EventSync does not deliver announcements.",
  ],
  "/contact": [
    "Contact",
    contact
      ? 'For help, privacy requests or corrections, contact <a href="mailto:' +
        contact +
        '">' +
        contact +
        "</a>."
      : "Contact the organizer who provided your private demo link.",
  ],
  "/login": [
    "Organizer sign-in",
    '<form id="login"><label>Organizer password<input required type="password" maxlength="256" autocomplete="current-password"></label><button class="primary">Sign in</button><p role="alert"></p></form>',
  ],
  "/404": ["404 · Page not found", "Check the address or return to EventSync."],
  "/500": ["500 · Something went wrong", "Please try again shortly."],
};
export const publicPaths = ["/about", "/privacy", "/terms", "/contact"];
const links =
  '<nav class="legal"><a href="/">Home</a><a href="/about">About</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/contact">Contact</a></nav>';
export function page(route) {
  const [heading, body] = pages[route] || [
    route === "/studio"
      ? "Channel sync and verification"
      : "Check an announcement",
    "",
  ];
  const title = heading + " | EventSync";
  const desc =
    {
      "/about":
        "Learn how organizers approve event changes and check outdated invitations.",
      "/live":
        "Check the latest approved venue, date and time before you travel.",
      "/pilot":
        "Try a campus announcement exercise using synthetic event details.",
      "/organizer":
        "Review approvals and correct four event announcements together.",
      "/studio":
        "Compare announcements, inspect event history and preview the attendee QR page.",
      "/login": "Sign in to manage approved event details.",
      "/privacy":
        "Learn how EventSync handles organizer records and invitations.",
      "/contact": "Get help with EventSync or request a correction.",
      "/terms": "Read the terms for using the EventSync demonstration.",
      "/404": "This EventSync page could not be found.",
      "/500": "EventSync could not complete the request. Try again shortly.",
    }[route] || description;
  const preview = presentation(origin, route, title, desc);
  const meta = `<meta name="pulse-page" content="${pulsePage}"><meta name="qr-mode" content="${offlineQR ? "offline" : "live"}">${preview}
 <meta name="robots" content="${production && publicPaths.includes(route) ? "index,follow" : "noindex,nofollow"}">`;
  if (route === "/pilot") return pilot.replace("<!-- metadata -->", preview);
  if (route === "/live")
    return `<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><meta name=robots content="noindex,nofollow">${preview}<link rel=icon href="/eventsync.svg"><link rel=stylesheet href="/style.css"><link rel=stylesheet href="/guest.css"><body class="focused attendee"><header><div class="wrap bar"><strong><img src="/eventsync.svg" width=33 height=33 alt=""><span>Event<b>Sync</b></span></strong><small>LIVE</small></div></header><main class=wrap><section class=pass><small id=verified aria-live=polite>Checking Irys Blackboard…</small><div id=decision></div><button id=refresh>Refresh details</button></section><form class=inviteBox id=inviteBox><h2>Check an invitation</h2><label for=inviteText>Paste a message or email. It stays on your device.</label><textarea id=inviteText maxlength=8000 rows=4 required placeholder="Meet us at North Lawn on Oct 24, 2026 at 6 PM"></textarea><button class=primary id=verifyInvite>Check details</button><div role=region aria-label="Verification result" id=inviteResult aria-live=polite></div></form><section id=attendScan hidden><h2>Check a printed poster</h2><p>Choose a clear photo with English text. It stays on this device.</p><input type=file accept="image/png,image/jpeg,image/webp" id=photo hidden><button class=primary id=choosePhoto>Choose poster photo</button><p id=ocrNote aria-live=polite></p><div id=changes></div></section></main><script src="/evidence.js"></script><script src="/scanner.js"></script><script src="/verify-invite.js"></script><script src="/attend.js"></script></body></html>`;
  if (route === "/" || route === "/about")
    return welcome(meta, route === "/about");
  if (route === "/studio")
    return `<!doctype html><html lang=en><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">${meta}<link rel=icon href="/eventsync.svg"><link rel=stylesheet href="/studio.css"></head><body><div id=root><p>Connecting to Irys Blackboard…</p></div><script src="/evidence.js"></script><script src="/scanner.js"></script><script src="/studio.js"></script></body></html>`;
  if (route === "/checker" || route === "/organizer")
    return dashboard
      .replace(
        "<header>",
        route === "/checker" ? '<body class="focused"><header>' : "<header>",
      )
      .replace(/<title>.*?<\/title>/, meta)
      .replace(
        "<dialog>",
        links +
          (organizerGate ? '<button id="logout">Sign out</button>' : "") +
          "<dialog>",
      );
  return `<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">${meta}<link rel=icon href="/eventsync.svg"><link rel=stylesheet href="/style.css"><main class="trust wrap"><a class="brand" href="/"><img src="/eventsync.svg" width="33" height="33" alt=""><span>Event<b>Sync</b></span></a><h1>${heading}</h1><div>${body}</div></main>${links}${route === "/login" ? '<script src="/auth.js"></script>' : ""}</html>`;
}
