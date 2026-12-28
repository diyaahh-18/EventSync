const pulseURL = document.querySelector("meta[name=pulse-page]")?.content;
const attendeeURL = (token) =>
  token === "pulse" && pulseURL ? pulseURL : location.origin + "/live/" + token;
const offlineQR =
  document.querySelector('meta[name="qr-mode"]')?.content === "offline";
function liveToken(board = s) {
  if (document.documentElement.hasAttribute("data-hosted"))
    return board.archived
      ? null
      : board.events.findLast((e) => ["sharing", "archive"].includes(e.kind))
          ?.link;
  if (selectedEvent === "tech") return "tech";
  return board.archived
    ? null
    : !selectedEvent
      ? "pulse"
      : board.events.findLast(
          (e) => e.kind === "sharing" || e.kind === "archive",
        )?.link;
}
function isOffline() {
  return offlineQR && !(pulseURL && liveToken() === "pulse");
}
function liveTools() {
  const { outdated: conflicts } = scanSummary(s);
  const remaining =
    new Date(s.approved.date + "T" + s.approved.time + ":00+05:30") -
    Date.now();
  const urgent = conflicts && remaining > 0 && remaining <= 86400000;
  return `${urgent ? "<div class=urgent role=alert>Starts within 24 hours on your device clock. Review " + conflicts + " outdated announcement" + (conflicts === 1 ? "" : "s") + " before sharing.</div>" : ""}
 <div class=liveBar>
 <button id=reviewChanges aria-expanded=false aria-controls=changeReview>${ic("grid")} Review changes</button>
 <button id=historyLive>${ic("history")} Change history</button>
 ${s.archived ? "" : `${s.checks ? "" : `<button id=exportLive>${ic("copy")} Correction pack</button>`}${`<button id=openLive>${ic(liveToken() ? "qr" : "lock")} Attendee QR${liveToken() ? "" : " · Private"}</button>`}`}
</div><section id=changeReview aria-labelledby=reviewTitle hidden></section>`;
}
function bindLive() {
  if ($("#openLive")) $("#openLive").onclick = liveDialog;
  $("#historyLive").onclick = async () => {
    try {
      const current = await latestDecision();
      if (current.id !== s.id) return;
      if (current.revision !== s.revision) {
        s = current;
        reference();
        queueCheck(0);
      }
      historyDialog();
    } catch {
      toast("Could not read Irys history. Please retry.");
    }
  };
  if ($("#exportLive")) $("#exportLive").onclick = packDialog;
  $("#brief").onclick = projectBrief;
  $("#reviewChanges").onclick = toggleReview;
  drawReview(reviewing?.board === s.id ? reviewing.index : undefined);
}
async function liveDialog() {
  try {
    const current = await latestDecision();
    if (current.id !== s.id) return;
    if (current.revision !== s.revision) {
      s = current;
      reference();
      queueCheck(0);
    }
  } catch {
    toast("Could not check approval. Please retry.");
    return;
  }
  const token = liveToken();
  if (!token) {
    show(
      isOffline() ? "Create an offline QR?" : "Enable EventSync Live?",
      isOffline()
        ? "<p>This private preview creates a code with the current name, venue, date and time. It works offline. Print a new copy after each change. Existing copies cannot be revoked.</p>"
        : `<p>Anyone with the link or QR code can see the event name, approved venue, date, time and approval timestamp, including future changes. The original poster, contact and history stay private. Offline QR codes contain a permanent copy of the details and cannot be revoked.</p><p>Enable only for events you want to share. Nothing is sent automatically.${document.documentElement.hasAttribute("data-hosted") && !s.checks ? " Synthetic demo links expire after 24 hours of inactivity." : ""}</p>`,
      isOffline() ? "Create offline QR" : "Enable live link",
      async () => {
        modal.querySelector(".primary").disabled = true;
        await sync("share");
        if (liveToken()) liveDialog();
      },
    );
    return;
  }
  const route = "/live/" + token;
  show(
    "Attendee QR code",
    `<div class=liveCode><img width=190 height=190 alt="QR code for approved event details" src="/api${route}/qr"><div><strong>${esc(s.profile.name)}</strong>
    <p>${esc(s.approved.venue)}<br>${fmt(s.approved, "date")} · ${fmt(s.approved, "time")} IST</p>
    <a href="${token === "pulse" && pulseURL ? pulseURL : route}" target="_blank" rel="noopener noreferrer">${isOffline() ? "Organizer preview · sign-in required" : "Open attendee page"} ↗</a></div></div>
    <p>${isOffline() ? "Offline copy · Scan with a text QR reader. No login required. Download a new code after each change." : "Scans open the latest approved details while the link is active."}</p>
    <div class=liveActions><a download="EventSync-QR.png" href="/api${route}/qr">Download PNG</a><a download="EventSync-QR.svg" href="/api${route}/qr.svg">Download SVG</a><button id=qrPrint>Poster with QR</button><button id=copyLive>${isOffline() ? "Copy details" : "Copy link"}</button></div>
 ${document.documentElement.hasAttribute("data-hosted") || (selectedEvent && selectedEvent !== "tech") ? "<button id=stopLive>Revoke link</button>" : ""}`,
    "Done",
    () => modal.close(),
  );
  modal.querySelector("[data-action=close]").hidden = true;
  modal.querySelector(".liveActions a").focus({ preventScroll: true });
  $("#copyLive").onclick = (e) =>
    copyLocal(
      e.currentTarget,
      isOffline()
        ? [
            s.profile.name,
            s.approved.venue,
            fmt(s.approved, "date"),
            fmt(s.approved, "time") + " IST",
          ].join("\n")
        : attendeeURL(token),
    );
  $("#qrPrint").onclick = () => savePack(true);
  if ($("#stopLive"))
    $("#stopLive").onclick = () =>
      show(
        "Revoke this link?",
        "<p>Revoking the link stops access to the page. Offline copies cannot be revoked.</p>",
        "Revoke link",
        () => sync("unshare"),
      );
}
function decisions() {
  return s.events.filter((e) => ["original", "approval"].includes(e.kind));
}
function historyDialog() {
  const board = s,
    route = endpoint().replace("/api", "/api/history");
  show(
    "Change history",
    `<p>Irys keeps organizer decisions in order. Forwarded invitations and local fixes cannot replace an approval.</p><button id=replayHistory>Replay Irys memory</button><ol class=decisionList></ol><button id=older>Load older decisions</button>`,
    "Done",
    () => modal.close(),
  );
  $("#replayHistory").onclick = () => replayMemory(board);
  const list = $(".decisionList"),
    button = $("#older");
  let before;
  async function more() {
    button.disabled = true;
    button.textContent = "Loading history…";
    try {
      const url = new URL(route, location.origin);
      if (before) url.searchParams.set("before", before);
      const r = await fetch(url, { cache: "no-store" });
      if (!r.ok) throw Error();
      const page = await r.json();
      if (!button.isConnected) return;
      if (page.id !== board.id || page.revision !== board.revision) {
        button.textContent = "Record changed. Reopen history.";
        return;
      }
      let previous = page.previous;
      const rows = page.items.reverse().map((e) => {
        const changed = keys.filter(
          (k) => !previous || previous[k] !== e.details[k],
        );
        const content = changed
          .map(
            (k) =>
              `<div>${labels[k]} · ${previous ? fmt(previous, k) + " → " : ""}<strong>${fmt(e.details, k)}</strong></div>`,
          )
          .join("");
        previous = e.details;
        return `<li><small>${esc(e.actor || e.source)}</small><p>${new Date(e.at).toLocaleString()}</p>${content || "Event profile updated"}<p>${esc(e.reason || "No reason recorded")}</p></li>`;
      });
      list.insertAdjacentHTML("beforeend", rows.reverse().join(""));
      before = page.before;
      button.hidden = !before;
      button.textContent = "Load older decisions";
      button.disabled = false;
    } catch {
      button.textContent = "Retry history";
      button.disabled = false;
    }
  }
  button.onclick = more;
  more();
}
function messageFor(board) {
  const a = board.approved;
  const previous = decisions()
    .slice(0, -1)
    .reverse()
    .find((e) => keys.some((k) => e.details[k] !== a[k]))?.details;
  const value = (d, k) => (k === "venue" ? d.venue : fmt(d, k));
  const changes = previous
    ? keys
        .filter((k) => previous[k] !== a[k])
        .map(
          (k) =>
            labels[k] +
            " changed from " +
            value(previous, k) +
            " to " +
            value(a, k) +
            ".",
        )
    : [];
  return (
    (changes.length ? "Important update for " : "Event details for ") +
    board.profile.name +
    "\n" +
    [...changes, keys.map((k) => value(a, k)).join(" · ")].join("\n")
  );
}
async function personalPack() {
  const id = s.id;
  let pack;
  show(
    "Fix All",
    '<div class="fixPack" aria-live="polite"><p>Checking the approved record and preparing four announcements…</p></div>',
    "Download all (.zip)",
    () => savePack(false, pack.board, pack),
  );
  const root = modal.querySelector(".fixPack"),
    button = modal.querySelector(".primary");
  const active = () => modal.open && root.isConnected && id === s.id;
  button.disabled = true;
  try {
    const board = await latestDecision();
    if (!active()) return;
    if (board.id !== id || board.archived || !board.checks) throw Error();
    if (board.revision !== s.revision) {
      s = board;
      render();
      if (focused) queueCheck(0);
    }
    const artwork = await packArtwork(board).catch(() => null);
    if (!active()) return;
    const { canvas, files } = await posterBundle(board, artwork);
    await ensureCurrent(board);
    if (!active()) return;
    const token = liveToken(board);
    const link = token && !isOffline() ? attendeeURL(token) : "";
    const texts = [1, 2, 3].map((index) => {
      const draft = packText(board, index);
      if (link && !draft.text.includes(link)) draft.text += "\n\n" + link;
      return draft;
    });
    pack = { board, canvas, files, texts };
    const note = artwork
      ? "Your artwork · Check the repaired areas before sharing."
      : board.posterFile
        ? "New template · The original poster could not be corrected reliably."
        : "New template · No original poster attached.";
    const change = messageFor(board).split("\n").slice(1, -1).join("\n");
    root.innerHTML = `<p class="fixApproved"><strong>${esc(board.profile.name)}</strong>${info(board.approved)} IST</p>
      <p>Review the four files. New drafts use the approved details when complete source text is unavailable.</p>
      <details><summary>${ic("insta")} Instagram poster <small>PNG</small></summary><p>${note}</p><div class="fixImage"></div></details>
      ${texts.map(({ text, original }, i) => `<details><summary>${ic(icons[i + 1])} ${["Website", "WhatsApp", "Email"][i]} <small>${original ? "Your wording" : "New draft"} · ${i === 0 ? "HTML" : "TXT"}</small></summary><pre>${esc(text)}</pre></details>`).join("")}
      ${token ? `<p>Also includes the ${isOffline() ? "offline" : "live"} attendee QR as a separate PNG.</p>` : ""}
      ${change ? `<details class=fixChanges><summary>Last approved change</summary><div class=noticeText>${esc(change)}</div></details>` : ""}
      <p class="fixNote">${ic("lock")}<span>Downloading leaves verification unchanged. Recheck each updated announcement after you replace it. Nothing is sent.</span></p>`;
    canvas.setAttribute("aria-label", "Instagram poster preview");
    canvas.setAttribute("role", "img");
    root.querySelector(".fixImage").append(canvas);
    button.disabled = false;
    modal.scrollTop = 0;
  } catch {
    if (!active()) return;
    root.innerHTML =
      "<p>Couldn’t confirm the latest approval. Try again to refresh the four files.</p>";
    button.textContent = "Try again";
    button.onclick = personalPack;
    button.disabled = false;
  }
}

function packDialog() {
  if (s.checks) return personalPack();
  const board = s,
    message = messageFor(board);
  show(
    "Correction pack",
    `<p>Approved replacement text for WhatsApp, email and the website, plus a new poster template. ${liveToken() ? (isOffline() ? "Includes an offline QR. Replace it after any change." : "Includes the live QR code.") : "Live sharing stays off."}</p><div class=noticeText>${esc(message)}</div><button id=copyUpdate>Copy update</button><p>Review before sending. Original artwork is unchanged.</p>`,
    "Download ZIP",
    () => savePack(false, board),
  );
  $("#copyUpdate").onclick = async (e) => {
    const button = e.currentTarget;
    try {
      await ensureCurrent(board);
      await copyLocal(button, message);
    } catch {
      toast("Refresh the event before copying.");
      modal.close();
    }
  };
}
async function ensureCurrent(board) {
  const latest = await latestDecision();
  if (
    latest.id !== board.id ||
    latest.revision !== board.revision ||
    s.id !== board.id ||
    s.revision !== board.revision
  )
    throw Error();
}
function canvasBlob(canvas) {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error())), "image/png"),
  );
}
async function posterBundle(board, artwork) {
  const canvas =
    artwork || posterCanvas(board.approved, { includeContact: !board.checks });
  const token = liveToken(board);
  const files = {};
  if (token) {
    const qr = new Image();
    qr.src = "/api/live/" + token + "/qr";
    await qr.decode();
    if (!artwork) {
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ff6035";
      ctx.fillRect(625, 600, 410, 315);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(qr, 680, 610, 290, 290);
      ctx.fillStyle = "#121110";
      ctx.font = "bold 24px Arial";
      ctx.fillText(
        isOffline() ? "SCAN FOR EVENT DETAILS →" : "SCAN FOR LIVE DETAILS →",
        64,
        875,
      );
    }
    const qrCanvas = document.createElement("canvas");
    qrCanvas.width = qrCanvas.height = 640;
    qrCanvas.getContext("2d").drawImage(qr, 0, 0);
    files[isOffline() ? "Event-QR.png" : "Live-QR.png"] = new Uint8Array(
      await (await canvasBlob(qrCanvas)).arrayBuffer(),
    );
  }
  return { canvas, files };
}
async function savePack(onlyPoster, board = s, pack = null) {
  const button = onlyPoster ? $("#qrPrint") : modal.querySelector(".primary");
  button.disabled = true;
  const label = button.textContent;
  button.textContent = "Preparing…";
  try {
    await ensureCurrent(board);
    const { canvas, files } = pack || (await posterBundle(board));
    const token = liveToken(board);
    let blob = await canvasBlob(canvas);
    if (!onlyPoster) {
      if (!window.fflate)
        await new Promise((resolve, reject) => {
          const tag = document.createElement("script");
          tag.src = "/zip.js";
          tag.onload = resolve;
          tag.onerror = reject;
          document.head.append(tag);
        });
      const { strToU8, zipSync } = window.fflate;
      const msg = pack
        ? ""
        : messageFor(board) +
          (token && !isOffline() ? "\n" + attendeeURL(token) : "");
      const [web, whatsapp, email] = pack
        ? pack.texts.map((item) => item.text)
        : [
            msg,
            msg,
            "Subject: " + board.profile.name + " · Confirmed details\n\n" + msg,
          ];
      files["Instagram-poster.png"] = new Uint8Array(await blob.arrayBuffer());
      files["WhatsApp.txt"] = strToU8(whatsapp);
      files["Email.txt"] = strToU8(email);
      files["Website.html"] = strToU8(
        '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' +
          esc(board.profile.name) +
          "</title><main><h1>" +
          esc(board.profile.name) +
          "</h1><p>" +
          esc(web).replaceAll("\n", "<br>") +
          "</p></main></html>",
      );
      blob = new Blob([zipSync(files, { level: 0 })], {
        type: "application/zip",
      });
    }
    await ensureCurrent(board);
    if (!modal.open || !button.isConnected) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = onlyPoster
      ? isOffline()
        ? "EventSync-poster.png"
        : "EventSync-Live.png"
      : "EventSync-corrections.zip";
    link.click();
    if (pack) {
      const note = modal.querySelector(".fixNote span");
      note.textContent =
        "Download started. Your checks and original poster are unchanged. Recheck the updated copies when ready.";
      modal.scrollTop = modal.scrollHeight;
    }
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  } catch {
    if (!modal.open || !button.isConnected) return;
    if (pack) {
      modal.querySelector(".fixPack").innerHTML =
        "<p role=alert>The event changed or the download failed. Refresh the preview before downloading.</p>";
      button.onclick = personalPack;
      button.textContent = "Refresh preview";
    } else {
      modal.close();
      toast("Could not verify this export. Refresh and try again.");
    }
  } finally {
    if (button.textContent === "Preparing…") button.textContent = label;
    button.disabled = false;
  }
}
function quickDemo() {
  show(
    "30-second judge demo",
    "<p>Simulate a venue change, a late WhatsApp invite and a restart on a separate Pulse Fest board. Your events stay untouched.</p>",
    "Run demo",
    runQuickDemo,
  );
}
async function runQuickDemo() {
  let board = s;
  const url = endpoint();
  show(
    "Pulse Fest · Guided Demo",
    "<div id=demoRun aria-live=polite>Creating an isolated Irys board…</div>",
    "Exit",
    () => modal.close(),
  );
  const panel = $("#demoRun");
  const active = () => panel.isConnected && modal.open;
  async function step(action, params = {}) {
    if (!active()) throw Error();
    const r = await fetch(action === "judge" ? url : "/api?judge=" + board.id, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        id: board.id,
        revision: board.revision,
        ...params,
      }),
    });
    if (!r.ok) throw Error();
    const data = await r.json();
    if (action === "proof") return data;
    board = data;
  }
  async function frame(title, copy, ms) {
    if (!active()) throw Error();
    panel.innerHTML = `<h3>${title}</h3><p>${copy}</p>${irysNetwork(board)}`;
    if (ms) await new Promise((resolve) => setTimeout(resolve, ms));
  }
  try {
    const checks = [];
    function checkStage(stage, expected, venue) {
      const conflicts = board.cards.flatMap((card, i) =>
        keys.some((k) => card[k] !== board.approved[k]) ? [names[i]] : [],
      );
      if (
        board.cards.length !== 4 ||
        conflicts.length !== expected ||
        board.approved.venue !== venue
      )
        throw Error();
      checks.push({
        stage,
        approved: board.approved,
        conflicts,
        revision: board.revision,
      });
    }
    await step("judge", { scenario: "venue" });
    checkStage("Original", 0, "North Lawn");
    await frame(
      "Four matching announcements",
      "The committee approves North Lawn.",
      3200,
    );
    await step("approve", {
      details: { ...board.approved, venue: "Central Arena" },
    });
    checkStage("Moved indoors", 4, "Central Arena");
    await frame(
      "Venue changed to Central Arena",
      "The four announcements still say North Lawn.",
      4300,
    );
    await step("all");
    checkStage("Local correction", 0, "Central Arena");
    await frame(
      "Local copies corrected",
      "The original approval remains in the decision history.",
      3300,
    );
    await step("late");
    checkStage("Late WhatsApp forward", 1, "Central Arena");
    if (board.cards[2].venue !== "North Lawn") throw Error();
    await frame(
      "An old invitation arrives",
      "WhatsApp says North Lawn. Only the organizer’s approval can change the venue, so Central Arena still stands.",
      4900,
    );
    await step("fix", { index: 2 });
    checkStage("Forward corrected", 0, "Central Arena");
    await frame(
      "Checking Irys memory",
      "A fresh process is reading the board using only its ID.",
      1800,
    );
    const proof = await step("proof");
    if (
      !proof.match ||
      proof.id !== board.id ||
      keys.some((k) => proof.approved[k] !== board.approved[k])
    )
      throw Error();
    await frame(
      "Verified after restart",
      "A fresh reader recovered Central Arena from Irys. All four copies match. Nothing was sent.",
      0,
    );
    if (!active()) return;
    panel.insertAdjacentHTML(
      "beforeend",
      `<section class=receipt><strong>Late forward · North Lawn</strong><br>Approved before and after the forward · Central Arena<br>Recovered from board ID alone · ${esc(proof.approved.venue)}
    <code>Board ${esc(proof.id)}<br>Reader PID ${proof.pid} · ${proof.count} entries · ${proof.elapsed} ms</code>
    <button id=replayRun>Replay this run</button><button id=proofFile>Download run evidence</button></section>`,
    );
    window.venueView.demo(panel, board, proof);
    $("#replayRun").onclick = () => replayMemory(board);
    $("#proofFile").onclick = () =>
      saveEvidence(
        "EventSync-proof.json",
        JSON.stringify(
          {
            synthetic: true,
            source: "Local Irys Blackboard MCP",
            completed: new Date().toISOString(),
            checks,
            comparison: {
              approval: proof.approvalEntry,
              evidence: proof.latestEvidence,
              statelessWithId: "no reference",
              statelessWithApproval: proof.approved.venue,
            },
            proof,
          },
          null,
          2,
        ),
        "application/json",
      );
  } catch {
    if (active())
      panel.textContent = "The demo could not finish. Close and try again.";
  }
}

function saveEvidence(filename, content, type) {
  const link = document.createElement("a");
  link.download = filename;
  link.href = URL.createObjectURL(new Blob([content], { type }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
function projectBrief() {
  show(
    "One venue change, four old invites",
    `<div class=brief>
 <p>A campus festival moves indoors because of rain. The website gets updated. A volunteer forwards yesterday’s poster to 200 students. Which venue should they trust?</p>
 <p>In this synthetic example, the organizer approves the move once. EventSync checks the copies volunteers have, and an attendee QR gives students the details. The QR format depends on hosting. The private preview defaults to an offline copy.</p>
 <div class=studyStats><strong>50 of 50</strong> synthetic cases matched the expected result on a rerun after two parser fixes. The baseline scored 48 of 50. All five fresh readers recovered the correct approval.</div>
 <p><a download href="/demo.mp4">Narrated walkthrough (MP4)</a> &nbsp; <a download="EventSync-study.pdf" href="/study.pdf">Test results (PDF)</a></p>
 <p><a href="/pilot" target="_blank" rel="noopener noreferrer">Start timed campus pilot ↗</a> · Two rounds, no sign-in to EventSync. No participant results have been collected.</p>
 <details open><summary>Who would use this first?</summary>
 <p>Student festival leads who coordinate separate design, web and messaging teams. India’s <a href="https://aishe.gov.in/aishe-final-report/" target="_blank" rel="noreferrer">AISHE 2021–22 survey</a> lists 45,473 registered colleges. The share facing this problem is unknown.</p>
 <p>If 10% had one relevant team with four changed events each year, that would mean about 18,188 reviews. This is an illustrative scenario. Demand has yet to be measured.</p></details>
 <details><summary>What does Irys remember?</summary>
 <p>Local OCR reads English poster text. The checker compares extracted fields with the approval in Irys Blackboard. A newly received invite is evidence, never an approval. The demo starts a fresh reader with only the board ID and checks the full recovered state.</p>
 <p>Review OCR errors and ambiguous dates manually. This prototype uses a local MCP server and local channel copies. It cannot retract a forwarded message.</p></details>
 <details><summary>How would we test demand?</summary>
 <p>Invite five campus clubs through their festival coordinators. Ask each to check two equivalent sets of synthetic announcements, one manually and one with EventSync. Alternate the order. Record time, missed conflicts and incorrect flags. Check back in a week to measure actual repeat use.</p>
 <p>Share anonymized results with permission in the campus organizer group, including failures and the number of teams who declined.</p>
 <button id=pilotCopy>Copy pilot invitation</button>
 <button id=pilotSheet>Download pilot worksheet</button></details></div>`,
    "Run judge demo",
    quickDemo,
  );
  $("#pilotCopy").onclick = (e) =>
    copyLocal(
      e.currentTarget,
      "Your fest moved indoors. Would yesterday’s WhatsApp forward still send people to the lawn? We’re looking for five campus teams to try EventSync in a 10-minute test with fictional posters and messages. We’ll compare it with your usual checklist and share what we learn with permission. Interested in a walkthrough?",
    );
  $("#pilotSheet").onclick = () =>
    saveEvidence(
      "EventSync-pilot.csv",
      "team_code,consent,invitation_response,task_order,method,scenario,known_conflicts,missed_conflicts,false_flags,seconds_to_correct,returned_for_second_event,permission_to_quote\r\n",
      "text/csv",
    );
}
let reviewing;
function drawReview(index) {
  const region = $("#changeReview");
  const toggle = $("#reviewChanges");
  if (index === undefined) {
    reviewing = undefined;
    toggle.setAttribute("aria-expanded", "false");
    region.hidden = true;
    region.replaceChildren();
    return;
  }
  reviewing = { board: s.id, index };
  toggle.setAttribute("aria-expanded", "true");
  region.hidden = false;
  const card = s.cards[index],
    changed = diff(card),
    status = checkSource(s, index).state,
    pending = status === "Unchecked" || status === "Needs review";
  region.innerHTML = `<div class=reviewHead><h2 id=reviewTitle>Review changes</h2>
    <button id=closeReview aria-label="Close comparison">${ic("close")}</button></div>
    <div class=reviewOptions role=group aria-label="Choose an announcement">${s.cards
      .map((copy, i) => {
        const label = checkSource(s, i).state,
          stale = label === "Outdated",
          pending = label === "Unchecked" || label === "Needs review";
        return `<button data-channel="${i}" aria-pressed="${index === i}">${ic(icons[i])} ${names[i]}<span class="${pending ? "pending" : stale ? "bad" : "ok"}" aria-label="${label}" role=img>${ic(pending ? "file" : stale ? "alert" : "check")}</span></button>`;
      })
      .join("")}</div>
    <table aria-label="${names[index]} comparison"><thead><tr><th scope=col>Detail</th><th scope=col>Current copy</th><th scope=col>Approved</th></tr></thead>
    <tbody>${keys
      .map((key) => {
        const from = s.checks?.[index]?.samples?.[key]
            ? esc(s.checks[index].samples[key])
            : fmt(card, key),
          to = fmt(s.approved, key);
        return `<tr><th scope=row>${key}</th>${changed.includes(key) ? `<td><del>${from}</del></td><td><ins>${to}</ins></td>` : `<td>${from}</td><td>${to}</td>`}</tr>`;
      })
      .join("")}</tbody></table>
    <div class=reviewFoot><span aria-live=polite class="${pending ? "pending" : changed.length ? "bad" : "ok"}">${pending ? status : changed.length ? changed.length + " outdated detail" + (changed.length === 1 ? "" : "s") : "All details match"}</span>
    <button data-action=preview data-index="${index}">${pending ? "Check source" : changed.length ? "Preview correction" : "View verified copy"} ${ic("arrow")}</button></div>`;
  $("#closeReview").onclick = () => {
    drawReview();
    toggle.focus();
  };
  for (const button of region.querySelectorAll("[data-channel]")) {
    button.onclick = () => {
      drawReview(Number(button.dataset.channel));
      region
        .querySelector("[aria-pressed=true]")
        .focus({ preventScroll: true });
    };
  }
}
async function toggleReview() {
  if (reviewing) return drawReview();
  const button = $("#reviewChanges");
  button.disabled = true;
  try {
    const latest = await latestDecision();
    if (!button.isConnected || latest.id !== s.id) return;
    if (latest.revision !== s.revision) {
      s = latest;
      reference();
      queueCheck(0);
    }
    drawReview(
      Math.max(
        0,
        s.cards.findIndex((card) => diff(card).length),
      ),
    );
    button.disabled = false;
    $("#reviewChanges").focus({ preventScroll: true });
    $("#liveTools").scrollIntoView({ block: "nearest" });
  } catch {
    toast("Could not refresh the approved details. Try again.");
  } finally {
    button.disabled = false;
  }
}

// Each branch compares one saved announcement with the same approval snapshot.
function irysNetwork(board, field = "venue", scanning = false) {
  const nodes = board.cards.map((card, i) => {
    const { state: labelText, changed: mismatch } = checkSource(board, i);
    const pending = labelText === "Unchecked" || labelText === "Needs review";
    const state =
      scanning || pending ? "queued" : mismatch.length ? "stale" : "matched";
    const label = scanning ? "Waiting" : labelText;
    const key = mismatch[0] || field;
    const x = 50 + i * 100;
    const path = "M200 0 V8 C200 36 " + x + " 15 " + x + " 48 V60";
    return {
      line: `<g class="${state}"><path d="${path}"/><path class=packet pathLength="100" d="${path}"/></g>`,
      node: `<div class="${scanning ? "" : "checked"}" data-result="${state}"><i>${ic(icons[i])}</i><b>${["Instagram", "Website", "WhatsApp", "Email"][i]}</b><span class="${scanning ? "" : pending ? "pending" : mismatch.length ? "bad" : "ok"}">${label}</span><small>${scanning ? "" : fmt(card, key)}</small></div>`,
    };
  });
  return `<div class=irysNet role=group aria-label="Irys Blackboard comparison">
  <div class=netHub>${ic("db")}<div>Irys Blackboard<strong>${fmt(board.approved, field)}</strong></div></div>
  <svg class=branches viewBox="0 0 400 60" preserveAspectRatio="none" aria-hidden=true>${nodes.map((n) => n.line).join("")}</svg>
  <div class=scanSteps>${nodes.map((n) => n.node).join("")}</div></div>`;
}

function replayMemory(board) {
  const entries = board.events;
  let index = 0,
    clock;
  show(
    "Irys memory replay",
    `<div class=replay><div id=memoryFrame aria-live=polite></div>
 <input id=memoryTrack type=range min=0 max="${entries.length - 1}" value=0 aria-label="History entry">
 <div class=playback><button id=backStep>Previous</button><button id=playSteps>Play</button><button id=nextStep>Next</button></div>
 <p>Read-only replay of board ${esc(board.id)}. Only approvals change the event details.</p></div>`,
    "Done",
    () => modal.close(),
  );
  const track = $("#memoryTrack"),
    play = $("#playSteps"),
    frame = $("#memoryFrame");
  function pause() {
    clearInterval(clock);
    clock = null;
    play.textContent = "Play";
  }
  function display(pos) {
    if (!frame.isConnected || !modal.open) return pause();
    index = Math.min(entries.length - 1, Math.max(0, pos));
    const e = entries[index];
    let approved, previous;
    for (let i = 0; i <= index; i++) {
      const item = entries[i];
      if (item.kind === "original") {
        approved = item.details;
      }
      if (item.kind === "approval") {
        previous = approved;
        approved = item.details;
      }
    }
    const title = {
      evidence: names[e.index] + " checked",
      original: "Original decision",
      approval: "Organizer approval",
      arrival: names[e.index] + " received",
      correction: names[e.index] + " corrected",
      sharing: "Sharing changed",
      archive: "Event archived",
      restore: "Event restored",
    }[e.kind];
    const from =
      e.kind === "approval"
        ? previous
        : e.kind === "arrival"
          ? e.details
          : null;
    const changes = from ? keys.filter((k) => from[k] !== approved[k]) : [];
    frame.innerHTML = `<small>Entry ${index + 1} of ${entries.length} · ${new Date(e.at).toLocaleString()}</small><h3>${title}</h3>
   <p>${esc(e.source)}${e.reason ? " · " + esc(e.reason) : ""}</p>
   ${e.kind === "arrival" ? "<strong>Evidence only. Approval unchanged.</strong>" : ""}
   ${changes.map((k) => `<div><del>${fmt(from, k)}</del> → <strong>${fmt(approved, k)}</strong></div>`).join("")}
   ${irysNetwork({ approved, ...channelState(entries.slice(0, index + 1), approved) }, changes[0] || "venue")}
   <small>Approved at this step</small><div>${info(approved)} IST</div>`;
    track.value = index;
    $("#backStep").disabled = index === 0;
    $("#nextStep").disabled = index === entries.length - 1;
    if (index === entries.length - 1) pause();
    play.disabled = entries.length === 1;
  }
  track.oninput = () => {
    pause();
    display(+track.value);
  };
  $("#backStep").onclick = () => {
    pause();
    display(index - 1);
  };
  $("#nextStep").onclick = () => {
    pause();
    display(index + 1);
  };
  play.onclick = () => {
    if (clock) return pause();
    if (index === entries.length - 1) display(0);
    play.textContent = "Pause";
    clock = setInterval(() => display(index + 1), 2100);
  };
  modal.addEventListener("close", pause, { once: true });
  display(0);
  modal.scrollTop = 0;
}
