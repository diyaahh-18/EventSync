"use strict";
const el = (id) => document.getElementById(id);
const safeText = (value) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
let checkedText = "",
  snapshot,
  photoText = "",
  requestNumber = 0;
function comparePhoto() {
  const target = el("changes");
  target.replaceChildren();
  if (!photoText || !snapshot) return;
  const board = {
    approved: snapshot.approved,
    events: [{ details: snapshot.approved }],
  };
  const hits = window.findFields(photoText, board);
  for (const key of ["venue", "date", "time"]) {
    const matches = hits.filter((h) => h.key === key);
    const line = document.createElement("p");
    const wrong = matches.filter((h) => !h.match);
    const value =
      key === "venue"
        ? board.approved.venue
        : key === "date"
          ? new Date(board.approved.date + "T12:00").toLocaleDateString(
              "en-US",
              { month: "short", year: "numeric", day: "numeric" },
            )
          : board.approved.time;
    line.innerHTML =
      "<b>" +
      key.toUpperCase() +
      "</b> " +
      (new Set(matches.map((h) => h.value.toLowerCase())).size > 1
        ? "Multiple values · Review · "
        : !matches.length
          ? "Not detected · "
          : wrong.length
            ? "<del>" +
              wrong.map((h) => safeText(h.raw)).join(", ") +
              "</del> → "
            : "Matches · ") +
      "<strong>" +
      safeText(value) +
      "</strong>";
    target.append(line);
  }
}
let pollTimer,
  failures = 0,
  retryAt = 0,
  lastVerified;
function scheduleRefresh(ms) {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(
    () => {
      if (!document.hidden) refresh();
    },
    ms + Math.random() * 3000,
  );
}
async function refresh() {
  if (Date.now() < retryAt) {
    el("inviteResult").textContent =
      "Waiting to reconnect. This invite is unverified.";
    return;
  }
  clearTimeout(pollTimer);
  let temporary = true,
    retry = 0;
  const n = ++requestNumber;
  const button = el("refresh");
  button.disabled = true;
  try {
    const response = await fetch("/api" + location.pathname, {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      temporary =
        response.status === 429 ||
        response.status >= 500 ||
        response.status === 408;
      const value = response.headers.get("retry-after");
      if (value)
        retry = /^\d+$/.test(value)
          ? Number(value) * 1000
          : Date.parse(value) - Date.now() || 0;
      throw Error();
    }
    const data = await response.json();
    if (n !== requestNumber) return;
    retryAt = 0;
    failures = 0;
    snapshot = data;
    lastVerified = data.verifiedAt;
    const d = data.approved;
    el("verified").textContent =
      "✓ Approved record · Checked · " +
      new Date(data.verifiedAt).toLocaleTimeString();
    el("decision").innerHTML =
      `<h1>${safeText(data.name)}</h1><small>APPROVED VENUE</small><h2>${safeText(d.venue)}</h2><p>${new Date(d.date + "T12:00").toLocaleDateString("en-US", { dateStyle: "full" })} · ${d.time} IST</p><p>Last approved ${new Date(data.approvedAt).toLocaleString()}</p>`;
    el("decision").insertAdjacentHTML(
      "beforeend",
      `<div class=attendeeActions><a target="_blank" rel="noreferrer" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(d.venue)}">Open in Maps ↗</a><button id=addCalendar>Add to Calendar</button></div>`,
    );
    el("addCalendar").onclick = () => {
      const start = new Date(d.date + "T" + d.time + ":00+05:30");
      const when = (x) =>
        x.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
      const safe = (v) => v.replace(/[\\;,]/g, (c) => "\\" + c);
      const calendar = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//EventSync//EN",
        "BEGIN:VEVENT",
        "UID:" + data.approvedAt + "@eventsync",
        "DTSTAMP:" + when(new Date()),
        "DTSTART:" + when(start),
        "DTEND:" + when(new Date(start.getTime() + 3600000)),
        "SUMMARY:" + safe(data.name),
        "LOCATION:" + safe(d.venue),
        "END:VEVENT",
        "END:VCALENDAR",
        "",
      ].join("\r\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([calendar], { type: "text/calendar" }),
      );
      a.download = "EventSync.ics";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    };
    if (checkedText) window.compareInvite(checkedText, d);
    if (el("attendScan")) el("attendScan").hidden = false;
    comparePhoto();
  } catch {
    if (n !== requestNumber) return;
    snapshot = null;
    el("inviteResult").replaceChildren();
    el("changes").replaceChildren();
    el("attendScan").hidden = true;
    if (temporary) {
      const delay = Math.max(
        retry,
        Math.min(60000, 3000 * 2 ** Math.min(failures++, 5)),
      );
      retryAt = Date.now() + delay;
      el("verified").textContent = lastVerified
        ? "Unverified · Last checked " +
          new Date(lastVerified).toLocaleString() +
          ". Retrying automatically."
        : "Unable to verify. Retrying automatically.";
      el("decision").querySelector(".attendeeActions")?.remove();
    } else {
      lastVerified = null;
      retryAt = 0;
      el("verified").textContent = "Unable to verify";
      el("decision").innerHTML =
        "<h1>Details unavailable</h1><p>Ask the organizer for a current link.</p>";
    }
  } finally {
    if (n === requestNumber) {
      button.disabled = false;
      if (temporary)
        scheduleRefresh(Math.max(0, retryAt - Date.now()) || 30000);
    }
  }
}
el("refresh").onclick = refresh;
el("inviteBox").onsubmit = async (event) => {
  event.preventDefault();
  checkedText = el("inviteText").value.trim();
  el("inviteResult").textContent = checkedText
    ? "Checking the latest approval…"
    : "Enter a message to check.";
  if (!checkedText) return;
  el("verifyInvite").disabled = true;
  try {
    await refresh();
  } finally {
    el("verifyInvite").disabled = false;
  }
};
el("inviteText").oninput = () => {
  checkedText = "";
  el("inviteResult").replaceChildren();
};
el("choosePhoto").onclick = () => el("photo").click();
el("photo").onchange = async (e) => {
  const file = e.target.files[0],
    note = el("ocrNote");
  e.target.value = "";
  if (!file) return;
  photoText = "";
  comparePhoto();
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 8388608) {
    note.textContent = "Choose a JPG, PNG or WebP up to 8 MB.";
    return;
  }
  el("choosePhoto").disabled = true;
  const url = URL.createObjectURL(file);
  try {
    note.textContent = "Opening photo…";
    const image = new Image();
    image.src = url;
    await image.decode();
    if (image.naturalHeight * image.naturalWidth > 20000000) throw Error();
    const canvas = document.createElement("canvas");
    const ratio = Math.min(
      1,
      2400 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    canvas.width = image.naturalWidth * ratio;
    canvas.height = image.naturalHeight * ratio;
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    photoText = await window.readPoster(canvas, note);
    await refresh();
    note.textContent = photoText
      ? "Review detected text against your photo. Red values differ from the approval."
      : "No text found. Try a clearer photo.";
  } catch {
    note.textContent =
      "Unable to read this photo. Try a smaller, clearer image.";
  } finally {
    URL.revokeObjectURL(url);
    el("choosePhoto").disabled = false;
  }
};
refresh();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !el("refresh").disabled) {
    if (retryAt > Date.now()) scheduleRefresh(retryAt - Date.now());
    else refresh();
  }
});
