import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { transform } from "esbuild";
import { presentation } from "../presentation.mjs";

const title = "Event Announcement Verification for Organizers | EventSync";
const description =
  "Verify event announcements against the organizer’s approved venue, date and time. Catch outdated details on posters, websites, WhatsApp and email.";
const routes = [
  "/",
  "/about",
  "/checker",
  "/contact",
  "/invite",
  "/privacy",
  "/studio",
  "/terms",
  "/workspace",
];

function schema(origin) {
  const org = origin + "/#organization";
  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": org,
        name: "EventSync",
        url: origin + "/",
        logo: origin + "/eventsync.svg",
        sameAs: ["https://github.com/diyaahh-18/EventSync"],
      },
      {
        "@type": "WebApplication",
        "@id": origin + "/#app",
        name: "EventSync",
        url: origin + "/",
        description,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Any",
        browserRequirements: "Requires JavaScript",
        publisher: { "@id": org },
        featureList: [
          "Event announcement verification",
          "Local poster text recognition",
          "Correction downloads",
          "Approved event history",
        ],
      },
    ],
  };
  return (
    '<script type="application/ld+json">' +
    JSON.stringify(graph).replaceAll("<", "\\u003c") +
    "</script>"
  );
}

function llms(origin, paths) {
  const labels = {
    "/": "Home and interactive event change demo",
    "/about": "About EventSync",
    "/checker": "Announcement checker",
    "/contact": "Contact and corrections",
    "/invite": "Browser-only text checker",
    "/privacy": "Privacy policy",
    "/studio": "Channel comparison studio",
    "/terms": "Terms of service",
    "/workspace": "Organizer sign-in",
  };
  return `# EventSync

> EventSync helps event organizers check posters, websites, WhatsApp invitations and emails against approved venues, dates and start times.

## How it works

- Organizers provide the announcements to check. EventSync does not monitor social accounts or send messages.
- The browser reads English poster text using optical character recognition. Organizers review the suggestions.
- Irys Blackboard records approvals separately from incoming announcements. A late invitation cannot change the approved schedule.
- Fix All prepares a ZIP of four corrections for review. Verification requires checking each replacement.

## Public pages

${paths.map((p) => "- [" + labels[p] + "](" + origin + p + ")").join("\n")}

## Scope

Pulse Fest is a fictional example. Personal events require authentication. Attendee links are shared at the organizer’s discretion.

## Source

- [EventSync on GitHub](https://github.com/diyaahh-18/EventSync)
`;
}

// Run after both builds have written their final HTML, including the /invite copy.
export async function finalizeSEO({ out, origin, enabled, preview }) {
  const paths = enabled ? routes : ["/", "/about", "/checker"];
  const guide = await readFile(
    new URL("./guide.html", import.meta.url),
    "utf8",
  );
  const css = await Promise.all(
    ["foundation.css", "welcome.css"].map((file) =>
      readFile(join(out, file), "utf8"),
    ),
  );
  css.push(await readFile(new URL("./guide.css", import.meta.url), "utf8"));
  const styles = await transform(css.join("\n"), {
    loader: "css",
    minify: true,
  });
  await writeFile(join(out, "landing.css"), styles.code);
  for (const path of [...paths, ...(enabled ? [] : ["/workspace"]), "/404"]) {
    const file =
      path === "/404" ? join(out, "404.html") : join(out, path, "index.html");
    let html = await readFile(file, "utf8");
    const meta =
      path === "/"
        ? [title, description]
        : path === "/invite"
          ? [
              "Event Invitation Text Checker | EventSync",
              "Paste an invitation and compare it with the approved venue, date and start time. Check for outdated event details privately in your browser.",
            ]
          : null;
    if (meta)
      html = html.replace(
        /<title>[\s\S]*?<link rel="stylesheet" href="\/foundation.css">/,
        () => presentation(origin, path, ...meta),
      );
    html = html
      .replace(/<meta name="robots"[^>]*>/g, "")
      .replace(
        "<title>",
        `<meta name="robots" content="${!preview && paths.includes(path) ? "index, follow" : "noindex, nofollow"}">\n<title>`,
      );
    if (path === "/") {
      html = html
        .replace("</head>", schema(origin) + "</head>")
        .replace('<link rel="stylesheet" href="/foundation.css">', "")
        .replace(
          /<link rel="?stylesheet"? href="\/welcome.css">/,
          '<link rel="stylesheet" href="/landing.css">',
        )
        .replace(
          /<h1 class="lead">.*?<\/h1>/,
          '<h1 class="lead">Verify event <br><em>announcements.</em></h1>',
        )
        .replace(
          /<div class="eyebrow">Event announcement checker<\/div>/,
          '<div class="eyebrow">For event organizers</div>',
        )
        .replace(
          /<p>EventSync (?:catches|helps spot) outdated details.*?<\/p>/,
          "<p>Check posters, websites, WhatsApp and email against the venue, date and time your organizer approved. Try moving the festival indoors.</p>",
        )
        .replace(
          '<div class="finish wrap">',
          enabled
            ? guide + '<div class="finish wrap">'
            : '<div class="finish wrap">',
        );
    }
    await writeFile(file, html);
  }
  const urls = preview ? [] : paths;
  await writeFile(
    join(out, "robots.txt"),
    preview
      ? "User-agent: *\nDisallow: /\n"
      : `User-agent: *
Allow: /
Disallow: /api/
Disallow: /live/
Disallow: /attendee/

Sitemap: ${origin}/sitemap.xml
`,
  );
  await writeFile(
    join(out, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((p) => "  <url><loc>" + origin + p + "</loc></url>").join("\n")}
</urlset>
`,
  );
  await writeFile(join(out, "llms.txt"), llms(origin, urls));
}
