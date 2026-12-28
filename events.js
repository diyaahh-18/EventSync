let selectedEvent = sessionStorage.getItem("selectedEvent") || "",
  catalog = [];
async function refreshEvents() {
  const hosted = document.documentElement.hasAttribute("data-hosted");
  if (hosted) await loadAccount();
  if (hosted && !personalName) catalog = [];
  else {
    const [r] = await Promise.all([
      fetch("/api/events"),
      hosted ? null : loadAccount(),
    ]);
    if (!r.ok) throw Error();
    catalog = await r.json();
  }
  if (hosted)
    catalog.unshift({ id: "pulse", demo: true, name: "Pulse Fest ’26" });
  if (selectedEvent === "tech")
    catalog.unshift({
      id: "tech",
      name: "TechSpark Summit 2026",
      tech: true,
    });
}
function eventBar() {
  return `<div class="eventBar"><label for="switchEvent">My events</label><select id="switchEvent" aria-label="Switch event">
 ${catalog.map((e) => `<option value="${e.demo ? "" : e.id}" ${e.demo ? (!selectedEvent ? "selected" : "") : e.tech || e.id === s.id ? "selected" : ""}>${esc(e.name)} · ${e.demo || e.tech ? "Synthetic Demo" : "Your Event"}${e.archived ? " · Archived" : ""}</option>`).join("")}
 </select><button data-action="create">＋ Create Event</button><button class="personal" data-action="personal">${personalName ? ic("lock") + " Account" : "Sign in"}</button></div>`;
}
function selectEvent(id) {
  selectedEvent = id;
  sessionStorage.setItem("selectedEvent", id);
  timeline = false;
  filter = "All";
}
document.addEventListener("change", (e) => {
  if (e.target.id !== "switchEvent") return;
  selectEvent(e.target.value);
  if (window.hostedWorkspace && !selectedEvent) location.assign("/checker");
  else location.reload();
});
const labels = {
  name: "Event name",
  organizer: "Organizer",
  contact: "Contact",
  description: "Description",
  venue: "Venue",
  date: "Date",
  time: "Time",
};
function manageEvent(create = false, draft = null, upload = {}) {
  const values = draft || (create ? {} : { ...s.profile, ...s.approved });
  const controls = Object.entries(labels)
    .map(
      ([k, label]) =>
        `<label>${label}<input name="${k}" type="${["date", "time"].includes(k) ? k : "text"}" maxlength="${{ name: 50, contact: 100, description: 250 }[k] || 60}" ${["description", "contact"].includes(k) ? 'placeholder="Optional"' : "required"} value="${esc(values[k] || "")}"></label>`,
    )
    .join("");
  show(
    create ? "Create Event" : "Manage Event",
    `<p>${create ? "Only your account can access this event and its saved poster." : !selectedEvent && document.querySelector("meta[name=pulse-page]")?.content ? "Pulse Fest is public. The event name, venue, date and time will appear on the attendee page. Use synthetic details only." : "Changes apply only to this event. Venue, date and time changes trigger a scan."}</p>
 ${create ? posterWidget() : ""}<form class=eventFields>${controls}${create ? "" : `<label>Reason for change<input name=reason maxlength=160 placeholder="Optional" value="${esc(values.reason || "")}"></label>`}</form>
 ${create || focused ? "" : `<div class=eventLinks>${s.checks ? "" : '<button data-action="entry">Enter announcement</button>'}<button data-action="scanEvent">Scan poster or text</button><button data-action="history">History</button>${selectedEvent ? '<button data-action="archive">Archive event</button>' : ""}</div>`}`,
    create ? "Review event" : "Review changes",
    () => {
      const form = $(".eventFields");
      if (!form.reportValidity()) return;
      const data = Object.fromEntries(
        [...new FormData(form)].map(([k, v]) => [k, v.trim()]),
      );
      for (const [key, value] of Object.entries(data)) {
        const field = form.elements[key];
        if ((field.required && !value) || /[<>\p{Cc}\p{Cf}]/u.test(value)) {
          field.setCustomValidity(
            "Enter plain text without angle brackets or control characters.",
          );
          field.oninput = () => field.setCustomValidity("");
          return field.reportValidity();
        }
      }
      const changes = Object.keys(data).filter((k) =>
        create
          ? data[k]
          : k === "reason"
            ? false
            : data[k] !== { ...s.profile, ...s.approved }[k],
      );
      if (!changes.length) {
        const field = form.elements.name;
        field.setCustomValidity("Change at least one field before saving.");
        form.oninput = () => field.setCustomValidity("");
        return field.reportValidity();
      }
      const { venue, date, time, reason, ...profile } = data;
      show(
        create ? "Confirm new event" : "Confirm changes",
        (upload.data ? '<img class="reviewPoster" alt="Poster to save">' : "") +
          changes
            .map(
              (k) =>
                `<p>${labels[k]}</p>${create ? "" : esc({ ...s.profile, ...s.approved }[k] || "—") + " → "}<strong>${esc(data[k] || "—")}</strong>`,
            )
            .join("") +
          (reason ? "<p>Reason</p>" + esc(reason) : ""),
        create ? "Confirm & create" : "Confirm & save",
        () => {
          modal.querySelector(".primary").disabled = true;
          sync(create ? "create" : "manage", {
            ...(upload.data
              ? {
                  poster: upload.data.split(",")[1],
                  samples: checkSamples(upload.text || "", {
                    approved: { venue, date, time },
                    events: [{ details: { venue } }],
                  }).samples,
                }
              : {}),
            profile,
            ...(reason ? { reason } : {}),
            details: { venue, date, time },
          });
        },
      );
      if (upload.data) $(".reviewPoster").src = upload.data;
      const back = modal.querySelector(".actions button");
      delete back.dataset.action;
      back.textContent = "Back";
      back.onclick = () => manageEvent(create, data, upload);
      modal.scrollTop = 0;
    },
  );
  if (create) bindPoster(upload);
  const fields = $(".eventFields");
  fields.addEventListener(
    "invalid",
    (e) => {
      const field = e.target;
      field.setAttribute("aria-invalid", "true");
      let error = field.parentNode.querySelector(".fieldError");
      if (!error) {
        error = document.createElement("span");
        error.className = "fieldError";
        error.id = "error-" + field.name;
        field.parentNode.append(error);
        field.setAttribute("aria-describedby", error.id);
      }
      error.textContent = field.validationMessage;
      field.addEventListener(
        "input",
        () => {
          error.remove();
          field.removeAttribute("aria-invalid");
          field.removeAttribute("aria-describedby");
        },
        { once: true },
      );
    },
    true,
  );
  modal.scrollTop = 0;
}
function enterCopy() {
  if (s.checks) {
    show(
      "Check an announcement",
      "<div class=eventLinks>" +
        names
          .map(
            (name, i) =>
              '<button data-action="capture" data-index="' +
              i +
              '">' +
              name +
              "</button>",
          )
          .join("") +
        "</div>",
      "Done",
      () => modal.close(),
    );
    return;
  }
  show(
    "Enter announcement",
    `<p>Replace one local copy with the details it actually shows. This cannot change the approved event.</p>
 <form class=entryForm><label>Channel<select name=index>${names.map((n, i) => `<option value="${i}">${n}</option>`).join("")}</select></label>
 ${keys.map((k) => `<label>${k}<input name="${k}" required maxlength=60 type="${k === "venue" ? "text" : k}" value="${esc(s.approved[k])}"></label>`).join("")}</form>`,
    "Review copy",
    () => {
      const form = $(".entryForm");
      if (!form.reportValidity()) return;
      const { index, ...details } = Object.fromEntries(new FormData(form));
      details.venue = details.venue.trim();
      if (!details.venue || /[<>\p{Cc}\p{Cf}]/u.test(details.venue)) {
        form.elements.venue.setCustomValidity("Use a plain-text venue.");
        form.oninput = () => form.elements.venue.setCustomValidity("");
        return form.reportValidity();
      }
      show(
        "Replace local copy?",
        art(Number(index), details) +
          "<p>Approved · " +
          info(s.approved) +
          "</p>",
        "Replace copy",
        () => sync("copy", { index: Number(index), details }),
      );
    },
  );
}
function archiveEvent() {
  const restore = s.archived;
  show(
    restore ? "Restore event?" : "Archive event?",
    `<p>${esc(s.profile.name)} will be ${restore ? "editable again" : "read-only until restored"}. Its board and history will be preserved. Existing attendee links stay revoked after restoration.</p>`,
    restore ? "Restore" : "Archive",
    () => sync(restore ? "restore" : "archive"),
  );
}
