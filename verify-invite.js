"use strict";
function compareInvite(text, approved) {
  const board = { approved, events: [{ details: approved }] };
  const hits = window.findFields(text, board);
  const fields = ["venue", "date", "time"];
  const missing = fields.filter((k) => !hits.some((h) => h.key === k));
  const wrong = hits.filter((h) => !h.match);
  const unclear = fields.some(
    (k) =>
      new Set(hits.filter((h) => h.key === k).map((h) => h.value.toLowerCase()))
        .size > 1,
  );
  const box = document.getElementById("inviteResult");
  const title = document.createElement("strong");
  title.textContent = unclear
    ? "Multiple details found. Confirm which one applies."
    : wrong.length
      ? "This invite has outdated details."
      : missing.length
        ? "Only part of the invite could be checked."
        : "Venue, date and time match.";
  title.className = wrong.length
    ? "mismatch"
    : missing.length || unclear
      ? "partial"
      : "confirmed";
  box.replaceChildren(title);
  const copy = document.createElement("p");
  let cursor = 0;
  for (const hit of unclear ? [] : wrong) {
    const old = document.createElement("del"),
      correct = document.createElement("ins");
    old.textContent = hit.raw;
    correct.textContent =
      approved[hit.key] + (hit.key === "time" ? " IST" : "");
    copy.append(text.slice(cursor, hit.start), old, " → ", correct);
    cursor = hit.end;
  }
  if (hits.length) {
    copy.append(text.slice(cursor));
    box.append(copy);
  }
  if (missing.length) {
    const note = document.createElement("p");
    note.textContent =
      "Couldn’t detect " +
      missing.join(", ") +
      ". Try a labeled venue, a named month and a time with AM or PM.";
    box.append(note);
  }
}
