const $ = (s) => document.querySelector(s),
  modal = $("dialog"),
  main = $("main");
const paths = {
  download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  qr: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h3v3h4v4 M14 20v1 M21 14v.5 M6 6h1v1H6z M17 6h1v1h-1z M6 17h1v1H6z",
  menu: "M3 6h18M3 12h18M3 18h18",
  close: "M6 6l12 12M18 6L6 18",
  upload: "M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6",
  copy: "M9 9h12v12H9zM5 15H3V3h12v2",
  file: "M14 2H5v20h14V7zM14 2v6h5M9 12h6M9 16h6",
  scan: "M3 8V4h5M16 4h5v4M3 16v4h5M16 20h5v-4M2 12h20",
  lock: "M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3",
  shield: "M12 2l9 4v5q0 7-9 11Q3 18 3 11V6zM8 12l3 3 5-6",
  play: "M6 3v18l14-9z",
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  history: "M3 11a9 9 0 1 1 2 7M3 4v7h6M12 7v5l4 2",
  reset: "M4 10a8 8 0 1 1 1 7M4 4v6h6",
  edit: "M4 16L17 3l4 4-13 13-5 1zM14 6l4 4",
  pin: "M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  date: "M3 5h18v16H3zM3 10h18M8 3v4M16 3v4",
  time: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2",
  check: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12l3 3 7-7",
  alert: "M12 3L1 21h22zM12 10v4M12 17v.2",
  insta:
    "M8 3h8q5 0 5 5v8q0 5-5 5H8q-5 0-5-5V8q0-5 5-5M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M17.5 6.5v.5",
  web: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20",
  chat: "M4 17a10 10 0 1 1 4 4l-6 1zM8 7q-2 3 3 8 5 4 6 0l-3-2-1 1-3-3 1-1-2-3z",
  mail: "M2 5h20v14H2zM2 6l10 8L22 6",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  db: "M3 6a9 4 0 1 0 18 0 9 4 0 1 0-18 0M3 6v12a9 4 0 0 0 18 0V6M3 12a9 4 0 0 0 18 0",
};
const ic = (k) =>
  `<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="${paths[k]}"/></svg>`;
const names = [
    "Instagram poster",
    "Event website",
    "WhatsApp invitation",
    "Email newsletter",
  ],
  icons = ["insta", "web", "chat", "mail"],
  keys = ["venue", "date", "time"];
let s,
  timeline = false,
  filter = "All",
  timer;
const esc = (v) =>
  v.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
const fmt = (d, k) =>
  !d?.[k]
    ? "—"
    : k === "venue"
      ? esc(d.venue)
      : k === "date"
        ? new Date(d.date + "T12:00").toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          })
        : new Date("2026-01-01T" + d.time).toLocaleTimeString("en-US", {
            hour: "numeric",
            minute: "2-digit",
          });
const diff = (d) => keys.filter((k) => d[k] && s.approved[k] !== d[k]);
const info = (d) => keys.map((k) => fmt(d, k)).join(" · ");
function toast(msg) {
  const t = $("[role=status]");
  t.textContent = msg;
  clearTimeout(timer);
  timer = setTimeout(() => (t.textContent = ""), 3300);
}
async function sync(action, params = {}) {
  try {
    const url = params.poster
      ? endpoint().replace("/api", "/api/events")
      : endpoint();
    const options = action
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            ...params,
            id: s?.id ?? "00000000",
            revision: s?.revision ?? 1,
          }),
        }
      : {};
    // A simultaneous proof or write can temporarily occupy the local MCP server.
    // Reuse the original revision so stale writes still fail.
    let r = await fetch(url, options);
    for (const delay of [120, 250, 450, 850]) {
      if (r.status !== 409 || action === "create") break;
      const current = await fetch(endpoint());
      if (!current.ok) break;
      const latest = await current.json();
      if (latest.id !== s.id || latest.revision !== s.revision) break;
      await new Promise((resolve) => setTimeout(resolve, delay));
      r = await fetch(url, options);
    }
    if (r.status === 410 && judge) {
      toast("Walkthrough expired. Restoring your board.");
      return leave();
    }
    if (r.status === 409) {
      modal.close();
      if (action === "create") return toast("Please retry creating the event.");
      toast("Board changed. Review the latest details.");
      return sync();
    }
    if (r.status === 401) {
      if (document.documentElement.hasAttribute("data-hosted")) selectEvent("");
      location.reload();
      return;
    }
    if (r.status === 404 && selectedEvent && !judge) {
      selectEvent("");
      if (window.hostedWorkspace) return location.reload();
      return sync();
    }
    if (!r.ok && (params.poster || action === "check") && modal.open) {
      const btn = modal.querySelector(".primary");
      btn.disabled = false;
      btn.textContent = "Retry save";
      const message = await r.json();
      modal.querySelector("h2").textContent =
        message.error || "Could not save poster";
      modal.scrollTop = 0;
      return;
    }
    if (!r.ok && action) {
      const { error } = await r.json();
      modal.close();
      toast(error || "Please try again.");
      return;
    }
    if (!r.ok) throw Error();
    const previous = s?.approved;
    const saved = await r.json();
    s = saved;
    if (action === "create") selectEvent(s.id);
    if (!judge && action !== "judge") await refreshEvents();
    if (action === "copy" || action === "check") {
      filter = "All";
      timeline = false;
    }
    signal("activity", { action: action || "view" });
    passed = false;
    if (action === "judge") {
      judge = s.id;
      sessionStorage.setItem("judge", judge);
      sessionStorage.setItem("scenario:" + judge, params.scenario);
    }
    if (judge || action === "all") {
      filter = "All";
      timeline = false;
    }
    modal.close();
    if (action === "approve" || action === "manage") {
      timeline = false;
      filter = "All";
      const field = keys.find((k) => previous?.[k] !== s.approved[k]);
      if (field) await scanChannels(field);
    }
    render();
    if (action === "check") {
      const source = main.querySelector(
        'article [data-index="' + params.index + '"]',
      );
      source?.focus({ preventScroll: true });
      source?.closest("article")?.scrollIntoView({ block: "nearest" });
    }
    if (focused && ["approve", "manage", "fix", "all"].includes(action)) {
      $(".reference").scrollIntoView({ block: "start" });
      if ($("#reviewChanges")?.getAttribute("aria-expanded") === "true") {
        $("#changeReview [aria-pressed=true]").focus({ preventScroll: true });
        $("#liveTools").scrollIntoView({ block: "nearest" });
      } else if (action === "fix") {
        const fixed = document.querySelector(
          `#channels [data-index="${params.index}"]`,
        );
        fixed?.focus({ preventScroll: true });
        fixed?.closest("article").scrollIntoView({ block: "nearest" });
      }
    }
    if (judge && action) {
      $(".guide")?.scrollIntoView({ block: "nearest" });
      if (action === "fix") return proof();
      if (["late", "all"].includes(action)) return;
    }
    if (s.publicPending)
      toast("Saved locally. Public update pending. Check the attendee page.");
    else if (action)
      toast(
        {
          judge: "Separate judge board created.",
          all: "All local copies corrected.",
          approve: "Approved details saved. All channels checked.",
          fix: "Local copy corrected. Nothing sent.",
          late: "Old invitation received. Approval unchanged.",
          share: "Live link enabled.",
          unshare: "Live link revoked.",
          create: "Private event created on its own Irys board.",
          manage: "Event updated.",
          check: "Announcement checked. Approval unchanged.",
          copy: "Local copy checked.",
          archive: "Event archived.",
          restore: "Event restored.",
          reset: "Demo reset on a new board.",
        }[action],
      );
    if (action === "check") return saved;
  } catch {
    if (!s) return fallback();
    if (modal.open) modal.close();
    toast("Could not sync. Check your connection and reload.");
  }
}
function art(i, d, compare = true) {
  const value = (k) =>
    compare && diff(d).includes(k) ? `<mark>${fmt(d, k)}</mark>` : fmt(d, k);
  const line = `<div class=line>${value("date")} &nbsp; / &nbsp; ${value("time")}${focused ? "<br>" : " &nbsp; / &nbsp; "}${value("venue")}</div>`;
  return `<div class="art a${i}">${
    [
      `<canvas aria-hidden="true"></canvas><section><small>${esc(s.profile.organizer.toUpperCase())} PRESENTS</small><div class="type ${s.profile.name.length > 14 ? "longName" : ""}">${esc(s.profile.name.toUpperCase())}</div>${line}</section>`,
      `<canvas aria-hidden="true"></canvas><section><small>✳ &nbsp; ${esc(s.profile.organizer)}</small><div class="type ${s.profile.name.length > 14 ? "longName" : ""}">${esc(s.profile.name)}</div>${line}</section>`,
      `<section><b>${esc(s.profile.organizer)}</b><br>🎉 ${esc(s.profile.name)} is here!<br>Join us at ${value("venue")} on ${value("date")} at ${value("time")}. <small>10:42 AM <b>✓✓</b></small></section>`,
      `<section><b>You're invited to ${esc(s.profile.name)}</b><p>${esc(s.profile.organizer)} ${esc(s.profile.contact)}</p>See you at ${value("venue")} on ${value("date")} at ${value("time")}.</section>`,
    ][i]
  }</div>`;
}
function card(d, i) {
  if (s.checks) return channelCard(d, i);
  const bad = diff(d);
  return `<article aria-label="${names[i]}"><div class=row><i class=i${i}>${ic(icons[i])}</i><b>${focused ? ["Instagram", "Website", "WhatsApp", "Email"][i] : names[i]}</b><span class="${bad.length ? "bad" : "ok"}">${bad.length ? ic("alert") + "Outdated" : ic("check") + "Verified"}</span></div>
 ${art(i, d)}<div class=bottom><div>${bad.length ? "Correct " + bad.map((k) => k + ": <strong>" + fmt(s.approved, k) + "</strong>").join(" · ") : focused ? (s.cards.some((c) => diff(c).length) ? "Matches approval" : "") : "Matches approved details"}</div><button data-action="preview" data-index="${i}" aria-label="${bad.length ? "Preview correction" : "View details"}${focused ? " for " + names[i] : ""}">${bad.length ? "Preview correction" : "View details"} ${ic("arrow")}</button></div></article>`;
}
function eventLabel() {
  return judge
    ? "Guided Demo"
    : selectedEvent && selectedEvent !== "tech"
      ? "Your Event"
      : "Synthetic Demo";
}
function render() {
  if (focused) return renderFocus();
  $("#home").className = timeline ? "" : "active";
  $("#historyBtn").className = timeline ? "active" : "";
  const { outdated: n, verified } = scanSummary(s);
  document.title = s.profile.name + " | EventSync";
  $("#reset").hidden = !!judge || !!selectedEvent;
  $(".demo").innerHTML = judge
    ? '<button data-action="leave">Exit demo</button>'
    : '<button data-action="judge">▷ Judge demo</button>';
  main.className = "wrap" + (judge ? " judging" : "");
  main.innerHTML = `${judge ? "" : eventBar()}<div class=hero><canvas aria-hidden="true"></canvas><section><small> <span></span> APPROVED EVENT &nbsp; / &nbsp; ${eventLabel()}</small><h1>${esc(s.profile.name)}</h1><div class="college">${esc(s.profile.organizer)}</div>${s.profile.description ? "<p>" + esc(s.profile.description) + "</p>" : ""}<div class=facts>${keys.map((k, i) => `<div>${ic(i ? k : "pin")} ${fmt(s.approved, k)}</div>`).join("")}</div><button class=primary data-action="${s.archived ? "archive" : "manage"}">${ic("edit")} ${s.archived ? "Restore event" : "Manage Event"}</button></section>${dashboardPoster()}</div>
 ${judge && !timeline ? guide() : ""}
 ${toolsRow(n)}
 ${
   timeline
     ? `<div class=title><h2>Decision timeline</h2>${s.checks ? "" : '<button data-action="late">Load old invitation</button>'}</div>` +
       s.events
         .map(
           (e, i) =>
             `<details ${i === s.events.length - 1 ? "open" : ""}><summary>${String(i + 1).padStart(2, "0")} &nbsp; ${{ evidence: names[e.index] + " checked", original: "Original decision", approval: "Details approved", sharing: "Live access updated", archive: "Event archived", restore: "Event restored", arrival: e.source === "Manual channel entry" ? names[e.index] + " entered" : "Late invitation received", correction: names[e.index] + " corrected" }[e.kind]} <em>${esc(e.source)}</em></summary>${info(e.details)}<p>${
               e.kind === "arrival"
                 ? "Evidence only. Approved details unchanged."
                 : e.kind === "approval"
                   ? (keys
                       .filter(
                         (k) =>
                           e.details[k] !==
                           s.events
                             .slice(0, i)
                             .reverse()
                             .find((x) =>
                               ["original", "approval"].includes(x.kind),
                             ).details[k],
                       )
                       .join(", ") || "Event profile") + " updated"
                   : eventLabel()
             } · ${new Date(e.at).toLocaleString()}</p></details>`,
         )
         .join("")
     : `
 <div class=title><h2>Announcements <sub>4</sub></h2><div class=filters>${["All", "Outdated", "Verified"].map((f, i) => `<button class="${filter === f ? "selected" : ""}" data-action="filter" data-filter="${f}">${i ? "<u></u>" : ""}${f} ${i ? [0, n, verified][i] : ""}</button>`).join("")}</div></div>
 <div class=grid>${s.cards.map((d, i) => (filter === "All" || checkSource(s, i).state === filter ? card(d, i) : "")).join("") || "No matching announcements."}</div>`
 }
 <footer>${ic("db")} Irys Blackboard · ${s.id} <span>Local only · ${eventLabel()} · Nothing sent</span></footer>`;
  if (s.archived)
    main
      .querySelectorAll('[data-action="all"],[data-action="late"]')
      .forEach((b) => (b.disabled = true));
  paint();
  if (s.posterFile) highlightUpload(s);
}
function show(title, body, cta, fn) {
  modal.innerHTML = `<h2>${title}</h2>${body}<div class=actions><button data-action="close">Cancel</button><button class=primary>${cta}</button></div>`;
  modal.querySelector(".primary").onclick = fn;
  modal.setAttribute("aria-label", title);
  modal.showModal();
  paint();
}
function preview(i) {
  if (s.checks) return openChannel(i);
  const d = s.cards[i],
    bad = diff(d),
    a = s.approved;
  const comparison = bad
    .map(
      (k) =>
        `<div class="change"><small>${k.toUpperCase()}</small> <del>${fmt(d, k)}</del> → <strong>${fmt(a, k)}</strong></div>`,
    )
    .join("");
  const prior =
    i === 0 &&
    (bad.length
      ? d
      : s.events.findLast(
          (e) =>
            ["original", "approval"].includes(e.kind) && diff(e.details).length,
        )?.details);
  const panels = prior
    ? `<div class="compare templateCompare"><div class=slideFrame><canvas class=art data-painted=true aria-label="Original announcement"></canvas><canvas class=art data-painted=true aria-label="Approved announcement"></canvas></div>
  <label class=wipe>${bad.length ? "Before" : "Past approval"} ↔ Approved<input type=range min=0 max=100 value=50 aria-label="Poster comparison"></label></div>`
    : `<div class="compare">${bad.length ? "<section><p>Current copy</p>" + art(i, d) + "</section>" : ""}<section><p>${bad.length ? "Correction preview" : "Verified copy"}</p>${art(i, a)}</section></div>`;
  show(
    names[i],
    panels +
      comparison +
      `<div class="exports"><button class="copyText">Copy approved text</button>${i === 0 ? (s.posterFile ? '<button data-action="poster">Correct uploaded poster</button><button class="png">Download template PNG</button>' : '<button class="png">Download poster PNG</button>') : ""}</div><p>${eventLabel()} · Nothing will be sent.</p>`,
    bad.length && !judge && !s.archived ? "Apply locally" : "Done",
    () =>
      bad.length && !judge && !s.archived
        ? sync("fix", { index: i })
        : modal.close(),
  );
  if (prior) {
    const slider = modal.querySelector(".wipe input");
    const [old, latest] = modal.querySelectorAll(".slideFrame canvas");
    for (const [canvas, data] of [
      [old, prior],
      [latest, a],
    ]) {
      canvas.width = 1080;
      canvas.height = 1350;
      canvas.getContext("2d").drawImage(posterCanvas(data), 0, 0);
    }
    slider.oninput = () => {
      latest.style.clipPath = "inset(0 0 0 " + slider.value + "%)";
      slider.setAttribute(
        "aria-valuetext",
        slider.value + "% original, " + (100 - slider.value) + "% approved",
      );
      old.parentElement.style.setProperty("--cut", slider.value + "%");
    };
    slider.oninput();
    attachPosterDrag(old.parentElement, slider);
  }
  const date = fmt(a, "date"),
    time = fmt(a, "time");
  const intro = [
    s.profile.organizer + " presents " + s.profile.name,
    s.profile.name + " · " + s.profile.organizer,
    "🎉 " + s.profile.name + " is here!",
    "Subject: You're invited to " + s.profile.name,
  ][i];
  const text =
    intro +
    "\n" +
    (i < 2
      ? a.venue + " · " + date + " · " + time
      : "Join us at " + a.venue + " on " + date + " at " + time + ".") +
    (selectedEvent && !judge ? "" : "\n" + eventLabel());
  $(".copyText").onclick = (e) => copyLocal(e.currentTarget, text);
  if (i === 0) $(".png").onclick = () => downloadPoster(a);
  modal.scrollTop = 0;
}
for (const [id, key, fn] of [
  [
    "home",
    "grid",
    () => {
      timeline = false;
      filter = "All";
      render();
    },
  ],
  [
    "historyBtn",
    "history",
    () => {
      timeline = true;
      render();
    },
  ],
  [
    "reset",
    "reset",
    () =>
      show(
        "Reset demo?",
        `<p>Start a fresh board with the original four announcements. ${document.documentElement.hasAttribute("data-hosted") ? "This replaces the current demo and its active link." : "The previous board stays on disk."}</p>`,
        "Reset demo",
        () => {
          timeline = false;
          filter = "All";
          sync("reset");
        },
      ),
  ],
]) {
  const b = $("#" + id);
  b.innerHTML = ic(key) + b.innerHTML;
  b.onclick = fn;
}
async function scanChannels(field) {
  const snapshot = s;
  const panel = document.createElement("dialog");
  panel.className = "liveScan";
  panel.setAttribute("aria-label", "Checking announcements");
  panel.innerHTML = `<small>APPROVAL SAVED · ${esc(s.profile.name)}</small><h2>Checking announcements</h2>
 <p>${info(s.approved)}</p><progress max="4" value="0"></progress>
 ${irysNetwork(snapshot, field, true)}
 <div class=count aria-live="polite"></div><button>Skip animation</button>`;
  document.body.append(panel);
  panel.showModal();
  let skip = matchMedia("(prefers-reduced-motion: reduce)").matches;
  panel.querySelector("button").onclick = () => {
    skip = true;
  };
  panel.oncancel = (e) => {
    e.preventDefault();
    skip = true;
  };
  let outdated = 0;
  const wait = (ms) =>
    skip ? Promise.resolve() : new Promise((r) => setTimeout(r, ms));
  try {
    for (const [i, row] of [
      ...panel.querySelectorAll(".scanSteps>div"),
    ].entries()) {
      const status = row.querySelector("span");
      const branch = panel.querySelectorAll(".branches g")[i];
      branch.setAttribute("class", "flowing");
      row.className = "checking";
      status.textContent = "Scanning";
      await wait(390);
      const card = snapshot.cards[i];
      const { state, changed: conflicts } = checkSource(snapshot, i);
      const pending = state === "Needs review" || state === "Unchecked";
      row.dataset.result = pending
        ? "queued"
        : conflicts.length
          ? "stale"
          : "matched";
      branch.setAttribute("class", row.dataset.result);
      row.querySelector("small").innerHTML = fmt(card, conflicts[0] || field);
      if (conflicts.length) outdated++;
      row.className = "checked";
      status.className = pending ? "pending" : conflicts.length ? "bad" : "ok";
      status.textContent = state;
      panel.querySelector("progress").value = i + 1;
      panel.querySelector(".count").textContent =
        `${i + 1} of 4 checked  ·  ${outdated} outdated`;
    }
    await wait(650);
  } finally {
    panel.close();
    panel.remove();
  }
}

function toolsRow(n) {
  const { verified } = scanSummary(s);
  const score = verified * 25;
  return `<div class=tools><div class=meter data-score="${score}"><b>${score}%</b><section>Consistency<small>${verified} of 4 verified</small></section></div>
 <button class=scanOpen data-action="scan">${ic("grid")} Check announcement</button>
 <button data-action="inspect">${ic("db")} Blackboard inspector</button>
 <button data-action="proof">${ic("check")} Live persistence proof</button>
 ${judge ? "" : s.checks ? (s.archived ? "" : `<button class="fix primary" data-action="pack">${ic("download")} Fix All</button>`) : `<button class=fix data-action="all" ${n ? "" : "disabled"}>Fix all${n ? " (" + n + ")" : ""}</button>`}</div>`;
}
const actions = {
  capture: (b) => openChannel(Number(b.dataset.index), true),
  poster: viewOriginal,
  preview: (b) => preview(Number(b.dataset.index)),
  leave,
  judge: startJudge,
  personal: () => accountDialog(),
  create: () => (personalName ? manageEvent(true) : accountDialog(true)),
  manage: () => manageEvent(),
  entry: enterCopy,
  archive: archiveEvent,
  history: () => {
    modal.close();
    timeline = true;
    render();
  },
  scanEvent: () => {
    modal.close();
    actions.scan();
  },
  late: () => sync("late"),
  all: () => sync("all"),
  pack: packDialog,
  fix: () => sync("fix", { index: 2 }),
  close: () => modal.close(),
  inspect: inspectBoard,
  proof,
  confirm: confirmScenario,
  filter: (b) => {
    filter = b.dataset.filter;
    render();
    document.querySelector(".filters .selected").focus();
  },
  scan: async () => {
    await loadScanner();
    modal.setAttribute("aria-label", "Check announcement");
    window.openScanner();
  },
};
document.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (button && Object.hasOwn(actions, button.dataset.action))
    actions[button.dataset.action](button);
});
if (focused) {
  judge = null;
  document.body.classList.add("focused");
  $(".bar").replaceChildren($(".bar strong"));
  main.innerHTML =
    '<div class="waiting" aria-live="polite">Loading approved details…</div>';
}
if (window.hostedWorkspace) window.hostedWorkspace();
else
  sync().then(() => {
    if (!focused && s && location.hash === "#judge") {
      history.replaceState(null, "", location.pathname);
      return startJudge();
    }
    if (!focused || !s) return;
    const entry = location.hash;
    if (entry) history.replaceState(null, "", location.pathname);
    if (entry === "#ai") ($("#tryContext") || $("#quickDemo"))?.click();
    if (entry === "#draft") $("#startCheck")?.click();
    if (entry === "#account") accountDialog();
    if (entry === "#create") actions.create();
    if (entry === "#replay") replayMemory(s);
    if (s.checks && /^#check[0-3]$/.test(entry))
      openChannel(Number(entry.at(-1)));
    if (entry === "#poster") preview(0);
    if (entry === "#review") $("#reviewChanges").click();
    if (entry === "#brief") projectBrief();
    if (entry === "#demo") $("#quickDemo")?.click();
    if (entry === "#qr") $("#openLive")?.click();
    if (entry === "#pack") $("#exportLive")?.click();
  });
