/* global module */
// Match source spans so punctuation and all unrelated text survive correction.
function findFields(text, board) {
  const hits = [],
    approved = board.approved;
  const clean = (v) => v.toLowerCase().replace(/\s+/g, " ").trim();
  function add(start, raw, key, match, value = raw) {
    const end = start + raw.length;
    if (!hits.some((h) => start < h.end && end > h.start))
      hits.push({ start, end, key, raw, match, value });
  }
  const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
  const month =
    "(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
  const day = "([0-3]?\\d)(?:st|nd|rd|th)?";
  const year = "(?:,?\\s+(\\d{4}))?";
  const [y, m, d] = approved.date.split("-").map(Number);
  function date(hit, Y, M, D) {
    if (M < 1 || M > 12 || D < 1 || D > new Date(Y || y, M, 0).getDate())
      return;
    add(
      hit.index,
      hit[0],
      "date",
      (!Y || Y === y) && M === m && D === d,
      Y
        ? [Y, String(M).padStart(2, "0"), String(D).padStart(2, "0")].join("-")
        : "",
    );
  }
  for (const reverse of [false, true]) {
    const pattern = reverse ? day + "[ .-]+" + month : month + "[ .-]+" + day;
    for (const h of text.matchAll(
      new RegExp("\\b" + pattern + year + "\\b", "gi"),
    ))
      date(
        h,
        +h[3],
        months.indexOf(h[reverse ? 2 : 1].slice(0, 3).toLowerCase()) + 1,
        +h[reverse ? 1 : 2],
      );
  }
  for (const h of text.matchAll(/\b(\d{4})[-/](\d\d?)[-/](\d\d?)\b/g))
    date(h, +h[1], +h[2], +h[3]);
  for (const h of text.matchAll(/\b(\d\d?)[-/.](\d\d?)[-/.](\d{4})\b/g)) {
    const a = +h[1],
      b = +h[2];
    if (a > 12 || b > 12 || a === b)
      date(h, +h[3], a > 12 ? b : a, a > 12 ? a : b);
  }
  for (const h of text.matchAll(
    /\b(\d{1,2})(?:[:.](\d{2}))?(?:[ \t]*([ap])\.?m\b|(?<=:\d\d)\b)/gi,
  )) {
    let hour = +h[1],
      min = +h[2] || 0;
    if (min > 59 || hour > 23 || (h[3] && (hour > 12 || !hour))) continue;
    if (h[3]) hour = (hour % 12) + (h[3].toLowerCase() === "p" ? 12 : 0);
    add(
      h.index,
      h[0],
      "time",
      hour * 60 + min ===
        +approved.time.slice(0, 2) * 60 + +approved.time.slice(3),
      String(hour).padStart(2, "0") + ":" + String(min).padStart(2, "0"),
    );
  }
  for (const h of text.matchAll(/\b(noon|midnight)\b/gi)) {
    const value = h[0].toLowerCase() === "noon" ? "12:00" : "00:00";
    add(h.index, h[0], "time", value === approved.time, value);
  }
  const known = [
    ...new Set(
      board.events
        .filter((e) => e.kind !== "evidence")
        .map((e) => e.details.venue)
        .filter(Boolean),
    ),
  ].sort((a, b) => b.length - a.length);
  function venue(i, v) {
    const extra = text
      .slice(i + v.length)
      .match(
        /^[ \t]*,?[ \t]+(?:block|wing|room|floor|building)[ \t]+[\p{L}\d-]+\b/iu,
      );
    if (extra) v += extra[0];
    add(i, v, "venue", clean(v) === clean(approved.venue));
  }
  for (const v of known) {
    const escaped = v
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      .replace(/ +/g, "[ \\t]+");
    for (const h of text.matchAll(
      new RegExp("(?<![\\w])" + escaped + "(?![\\w])", "gi"),
    ))
      venue(h.index, h[0]);
  }
  for (const h of text.matchAll(
    /(?:\b(?:venue|location|where)\s*(?:is\b|[:–—-])\s*|📍\s*|\b(?:at|moved to|relocated to)\s+(?:the\s+)?)(?![0-9])([^\n,;|!?.•]{2,80})/gi,
  )) {
    const i = h.index + h[0].length - h[1].length;
    const v = h[1]
      .split(/\s+(?:on|at|from|by|for|date|time|starts?|[-–—/])\b/i)[0]
      .trimEnd();
    if (/^[\p{L}][\p{L}\d '&()-]*$/u.test(v) && !/^\d/.test(v)) venue(i, v);
  }
  for (const h of text.matchAll(
    /^[ \t]*([a-z\d '&()-]{1,50}\b(?:hall|auditorium|arena|lawn|stadium|grounds?|theatre|theater|plaza|field|centre|center|campus))\b/gim,
  ))
    venue(h.index + h[0].length - h[1].length, h[1]);
  // A known name on either side of a choice never establishes a single venue.
  for (const h of hits.filter((h) => h.key === "venue")) {
    const left = text
      .slice(Math.max(0, h.start - 75), h.start)
      .match(/([\p{L}\d][\p{L}\d '&-]{0,58}?)[ \t]+or[ \t]+$/iu);
    const right = text
      .slice(h.end, h.end + 75)
      .match(/^[ \t]+or[ \t]+([\p{L}\d][\p{L}\d '&-]{0,58})/iu);
    if (left) venue(h.start - left[0].length, left[1]);
    if (right)
      venue(h.end + right[0].length - right[1].length, right[1].trimEnd());
  }
  return hits.sort((a, b) => a.start - b.start);
}

// Only detected fragments travel to the server. Never fill gaps from the approval.
function checkSamples(text, board) {
  const hits = findFields(text, board);
  const samples = {};
  for (const key of ["venue", "date", "time"]) {
    const group = hits.filter((h) => h.key === key);
    const values = new Set(group.map((h) => h.value.toLowerCase().trim()));
    if (values.size !== 1 || values.has("")) continue;
    if (
      key === "time" &&
      group.some((h) =>
        /^\s*(?:UTC|GMT|BST|CET|CEST|[PECM][SD]T|[+-]\d\d:?\d\d)\b/i.test(
          text.slice(h.end),
        ),
      )
    )
      continue;
    const raw = group[0].raw.replace(/\s+/g, " ").trim();
    if (raw.length > 60 || /[<>\p{Cc}\p{Cf}]/u.test(raw)) continue;
    // A matching venue prefix does not establish a match for a longer location.
    if (
      key === "venue" &&
      group.some((h) => {
        const suffix = text.slice(h.end, h.end + 80).split("\n")[0];
        if (
          /^[ \t]+(?:on|at|from|for|by|date|time|starts?|[a-z]{3,9} \d)\b/i.test(
            suffix,
          )
        )
          return false;
        return /^(?:,?[ \t]+(?:block|wing|room|annex|building|north|south|east|west|or|and|extension)\b|[ \t]+[A-Z0-9]\b)/i.test(
          suffix,
        );
      })
    )
      continue;
    samples[key] = raw;
  }
  return { samples, hits };
}
function normalizeEvidence(samples, approved) {
  const details = {};
  for (const key of ["venue", "date", "time"]) {
    const text = samples[key];
    if (!text) continue;
    if (key === "venue") {
      const canonical = (v) => v.trim().replace(/\s+/g, " ").toLowerCase();
      details.venue =
        canonical(text) === canonical(approved.venue) ? approved.venue : text;
      continue;
    }
    const hit = findFields(text, { approved, events: [] }).find(
      (h) => h.key === key && h.value && h.raw === text,
    );
    if (hit) details[key] = hit.value;
  }
  return details;
}
// Rebuild the same evidence state for the dashboard, fresh reader and replay.
function channelState(events, approved) {
  const first = events[0];
  const personal = first.source === "Organizer setup";
  const cards = Array.from({ length: 4 }, () =>
    personal ? {} : first.details,
  );
  const checks = personal ? Array(4).fill(null) : null;
  let posterFile = first.hasPoster ? "original" : null;
  for (const event of events) {
    const i = event.index;
    if (event.kind === "evidence") {
      cards[i] = normalizeEvidence(event.samples, approved);
      checks[i] = { at: event.at, samples: event.samples };
      if (event.asset) posterFile = event.asset;
    } else if (["arrival", "correction"].includes(event.kind)) {
      if (!personal) cards[i] = event.details;
      else if (event.source === "Manual channel entry") {
        cards[i] = event.details;
        checks[i] = { at: event.at, manual: true };
      }
    }
  }
  return { cards, checks, posterFile };
}
function checkSource(board, i) {
  const d = board.cards[i],
    check = board.checks?.[i];
  const missing = ["venue", "date", "time"].filter((k) => !d[k]);
  const changed = ["venue", "date", "time"].filter(
    (k) => d[k] && d[k] !== board.approved[k],
  );
  const state =
    board.checks && !check
      ? "Unchecked"
      : check?.manual
        ? "Needs review"
        : changed.length
          ? "Outdated"
          : missing.length
            ? "Needs review"
            : "Verified";
  return { missing, changed, state };
}
if (typeof module !== "undefined")
  module.exports = {
    findFields,
    checkSamples,
    normalizeEvidence,
    channelState,
    checkSource,
  };
