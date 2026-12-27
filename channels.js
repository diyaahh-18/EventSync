const captureLabels = [
  "Upload poster",
  "Add website text",
  "Paste message",
  "Paste email",
];
function scanSummary(board) {
  const states = board.cards.map((_, i) => checkSource(board, i).state);
  const count = (label) => states.filter((v) => v === label).length;
  return {
    verified: count("Verified"),
    outdated: count("Outdated"),
    review: count("Needs review"),
    empty: count("Unchecked"),
  };
}
function channelCard(d, i) {
  const { state, changed, missing } = checkSource(s, i);
  const check = s.checks[i],
    poster = i === 0 && s.posterFile;
  const title = ["Instagram", "Website", "WhatsApp", "Email"][i];
  const tone =
    state === "Verified" ? "ok" : state === "Outdated" ? "bad" : "pending";
  const action = !check
    ? poster
      ? "Check poster"
      : captureLabels[i]
    : changed.length
      ? "Review changes"
      : "View check";
  const field = (k) =>
    !d[k]
      ? "—"
      : changed.includes(k)
        ? "<mark>" + esc(check?.samples?.[k] || d[k]) + "</mark>"
        : fmt(d, k);
  const content = poster
    ? '<img class=sourcePoster width=240 height=190 loading=lazy alt="Saved event poster" src="/api/poster?event=' +
      s.id +
      '">'
    : check
      ? "<section><b>" +
        esc(s.profile.name) +
        "</b><br>" +
        keys.map(field).join("<br>") +
        "</section>"
      : "<section>" +
        ic(i ? icons[i] : "upload") +
        "<b>" +
        captureLabels[i] +
        "</b><small>" +
        (i ? "Compare with approved details" : "PNG, JPEG or WebP") +
        "</small></section>";
  const note = changed.length
    ? "Correct " +
      changed
        .map((k) => k + " · <strong>" + fmt(s.approved, k) + "</strong>")
        .join("<br>")
    : !check
      ? poster
        ? "Scan your saved poster"
        : "No announcement checked"
      : check.manual
        ? "Check the source to verify"
        : missing.length
          ? "Review " + missing.join(", ")
          : "Matches approval · " +
            new Date(check.at).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
            });
  return (
    '<article aria-label="' +
    names[i] +
    '"><div class=row><i class=i' +
    i +
    ">" +
    ic(icons[i]) +
    "</i><b>" +
    title +
    '</b><span class="' +
    tone +
    '">' +
    (tone === "ok" ? ic("check") : tone === "bad" ? ic("alert") : "") +
    state +
    "</span></div>" +
    '<div class="art captured ' +
    (poster ? "withPoster" : check ? "a" + i : "unfilled shade" + i) +
    '">' +
    content +
    "</div><div class=bottom><div>" +
    note +
    '</div><button data-action="preview" data-index="' +
    i +
    '">' +
    action +
    " " +
    ic("arrow") +
    "</button></div></article>"
  );
}
function fieldTable(details, raw, approved) {
  return (
    "<div class=sourceFields>" +
    keys
      .map((k) => {
        const value = details[k],
          original = esc(raw?.[k] || value || "");
        return (
          "<div><small>" +
          labels[k] +
          "</small>" +
          (value
            ? value === approved[k]
              ? "<strong>" + original + "</strong>"
              : "<del>" +
                original +
                "</del> → <ins>" +
                fmt(approved, k) +
                "</ins>"
            : "<span>Needs review</span> · " + fmt(approved, k)) +
          "</div>"
        );
      })
      .join("") +
    "</div>"
  );
}
function openChannel(i, replace = false) {
  const board = s,
    check = board.checks[i];
  if (!replace && (check || board.archived || (i === 0 && board.posterFile))) {
    const { state } = checkSource(board, i);
    show(
      names[i],
      "<p>" +
        state +
        (check ? " · " + new Date(check.at).toLocaleString() : "") +
        "</p>" +
        fieldTable(board.cards[i], check?.samples, board.approved) +
        (i === 0 && board.posterFile
          ? '<button data-action="poster">Review saved poster</button>'
          : "") +
        "<p>Approved · " +
        info(board.approved) +
        "</p><p>Check the updated source to change its status. Nothing is sent.</p>",
      board.archived ? "Done" : i === 0 ? "Upload poster" : captureLabels[i],
      () => (board.archived ? modal.close() : openChannel(i, true)),
    );
    if (!i && board.posterFile && !board.archived) {
      const recheck = document.createElement("button");
      recheck.textContent = "Recheck saved poster";
      recheck.onclick = async () => {
        recheck.disabled = true;
        try {
          const r = await fetch("/api/poster?event=" + board.id);
          if (!r.ok) throw Error();
          const file = new File([await r.blob()], "poster.webp", {
            type: "image/webp",
          });
          if (!recheck.isConnected || !modal.open) return;
          openChannel(0, true);
          const input = $(".posterWidget input"),
            transfer = new DataTransfer();
          transfer.items.add(file);
          input.files = transfer.files;
          input.dispatchEvent(new Event("change"));
        } catch {
          recheck.disabled = false;
          toast("Could not read the saved poster.");
        }
      };
      modal.querySelector("[data-action=poster]").after(recheck);
    }
    return;
  }
  const upload = {};
  show(
    names[i],
    "<p>Compare with " +
      info(board.approved) +
      " IST</p>" +
      (i
        ? "<label for=channelText>" +
          captureLabels[i] +
          '</label><textarea id=channelText rows=6 maxlength=8000 placeholder="Venue: …&#10;Date: 24 October 2026&#10;Time: 6 PM IST"></textarea>'
        : posterWidget()) +
      "<div id=sourceResult aria-live=polite></div><p class=accountHint>Only detected details" +
      (i ? "" : " and the resized poster") +
      " are saved. Full text stays in this tab for Fix All until reload. Include the year and one venue, date and start time in IST. Check the text before saving.</p>",
    "Save check",
    () => {
      if (board.id !== s.id || board.revision !== s.revision) {
        modal.close();
        toast("Approval changed. Check the source again.");
        return;
      }
      const payload = { index: i, samples: result.samples };
      if (!i) payload.poster = upload.data.split(",")[1];
      save.disabled = true;
      const source = input?.value;
      sync("check", payload).then((saved) => {
        if (saved && i)
          channelDrafts.set(board.id + ":" + i, {
            entry: saved.entries.at(-1).id,
            source,
          });
      });
    },
  );
  const root = $("#sourceResult"),
    save = modal.querySelector(".primary"),
    input = $("#channelText");
  save.disabled = true;
  let result;
  const examine = () => {
    const text = i ? input.value : upload.text || "";
    save.disabled = i ? !text.trim() : !upload.data;
    if (save.disabled) {
      root.replaceChildren();
      return;
    }
    result = checkSamples(text, board);
    const details = normalizeEvidence(result.samples, board.approved);
    const changed = keys.filter(
      (k) => details[k] && details[k] !== board.approved[k],
    );
    const complete = keys.every((k) => details[k]);
    let html = "",
      corrected = "",
      at = 0;
    for (const hit of result.hits) {
      if (!changed.includes(hit.key)) continue;
      const before = text.slice(at, hit.start);
      html +=
        esc(before) +
        "<del>" +
        esc(hit.raw) +
        "</del> <ins>" +
        fmt(board.approved, hit.key) +
        "</ins>";
      corrected +=
        before +
        (hit.key === "venue"
          ? board.approved.venue
          : fmt(board.approved, hit.key));
      at = hit.end;
    }
    corrected += text.slice(at);
    root.innerHTML =
      '<h3 class="' +
      (changed.length ? "bad" : complete ? "ok" : "pending") +
      '">' +
      (changed.length
        ? "Outdated"
        : complete
          ? "All three details match"
          : "Needs review") +
      "</h3>" +
      fieldTable(details, result.samples, board.approved) +
      (changed.length
        ? "<pre>" +
          html +
          esc(text.slice(at)) +
          "</pre>" +
          (complete && i
            ? "<button type=button id=copyChannel>Copy corrected text</button>"
            : "")
        : "");
    if ($("#copyChannel"))
      $("#copyChannel").onclick = (e) => copyLocal(e.currentTarget, corrected);
  };
  if (i) {
    input.oninput = examine;
    input.focus();
  } else bindPoster(upload, examine);
}

// A source is valid only for its own Irys evidence entry. It never enters persistent browser storage.
const channelDrafts = new Map();
function packText(board, index) {
  const draft = channelDrafts.get(board.id + ":" + index);
  const last = board.events.findLastIndex(
    (e) => e.kind === "evidence" && e.index === index,
  );
  const { approved, profile } = board;
  const value = (k) => (k === "venue" ? approved.venue : fmt(approved, k));
  const matches = (text) => {
    const parsed = normalizeEvidence(
      checkSamples(text, board).samples,
      approved,
    );
    return keys.every((k) => parsed[k] === approved[k]);
  };
  if (
    draft &&
    draft.entry === board.entries[last]?.id &&
    !checkSource(board, index).missing.length
  ) {
    let text = draft.source;
    const { hits } = checkSamples(text, board);
    for (const hit of hits.reverse()) {
      if (!hit.match)
        text = text.slice(0, hit.start) + value(hit.key) + text.slice(hit.end);
    }
    if (matches(text)) return { text, original: true };
  }
  const facts =
    "Venue: " +
    approved.venue +
    "\nDate: " +
    value("date") +
    "\nTime: " +
    value("time") +
    " IST";
  const name = profile.name;
  const text = [
    "",
    facts,
    "Join us for " +
      name +
      "!\n\n" +
      facts +
      "\n\nPlease share these confirmed details with your group.",
    "Subject: " +
      name +
      " · Confirmed event details\n\nHello,\n\nHere are the confirmed details for " +
      name +
      ".\n\n" +
      facts +
      "\n\nSee you there,\n" +
      profile.organizer,
  ][index];
  return { text, original: false };
}
