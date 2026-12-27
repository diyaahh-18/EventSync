let judge = sessionStorage.getItem("judge"),
  passed = false;
const endpoint = () =>
  judge
    ? "/api?judge=" + encodeURIComponent(judge)
    : selectedEvent
      ? "/api?event=" + encodeURIComponent(selectedEvent)
      : "/api";
function leave() {
  sessionStorage.removeItem("judge");
  judge = null;
  timeline = false;
  filter = "All";
  sync();
}
const scenarios = {
  venue: {
    label: "Venue change",
    icon: "pin",
    from: "North Lawn",
    to: "Central Arena",
    value: "Central Arena",
    cta: "Change venue",
  },
  date: {
    label: "Date postponement",
    icon: "date",
    from: "Oct 24, 2026",
    to: "Oct 31, 2026",
    value: "2026-10-31",
    cta: "Postpone event",
  },
  time: {
    label: "Time change",
    icon: "time",
    from: "6:00 PM",
    to: "7:30 PM",
    value: "19:30",
    cta: "Change time",
  },
};
function selectedScenario() {
  const original = s.events[0].details;
  return (
    keys.find((k) => original[k] !== s.approved[k]) ||
    keys.find((k) => k === sessionStorage.getItem("scenario:" + judge)) ||
    "venue"
  );
}
function startJudge() {
  const choice = judge ? selectedScenario() : "venue";
  show(
    "Judge demo mode",
    `<p>Choose one change to test across all four channels.</p>
 <fieldset class=scenarios aria-label="Scenario">${keys
   .map((k) => {
     const item = scenarios[k];
     return `<label><input type=radio name=scenario value="${k}" ${k === choice ? "checked" : ""}>${ic(item.icon)}<span><strong>${item.label}</strong><span>${item.from} → ${item.to}</span></span></label>`;
   })
   .join(
     "",
   )}</fieldset><p>Each walkthrough starts on a fresh board. Your main event stays untouched.</p>`,
    "Start walkthrough",
    () => {
      const scenario = $("input[name=scenario]:checked").value;
      sync("judge", { scenario });
    },
  );
}
function guide() {
  const k = selectedScenario(),
    scenario = scenarios[k];
  const original = s.events[0].details;
  const before = fmt(original, k),
    after = fmt(s.approved, k);
  const arrival = s.events.find((e) => e.kind === "arrival");
  const repaired = s.events.some((e) => e.kind === "correction");
  const pending = diff(s.cards[2]).length > 0;
  const step = passed
    ? 5
    : arrival
      ? 4
      : repaired
        ? 3
        : s.events.length > 1
          ? 2
          : 1;
  const [title, caption, cta, action] = [
    [
      "All four channels agree",
      `Review the proposed ${k} change from ${before} to ${scenario.to}.`,
      scenario.cta,
      "confirm",
    ],
    [
      `Four ${k} conflicts`,
      `The announcements still say ${before}. Update all four to ${after}.`,
      "Fix all",
      "all",
    ],
    [
      "A student forwards an old invite",
      `All four copies agree on ${after}. Scan this archived WhatsApp message to see whether it can change the approved ${k}.`,
      "Scan forwarded invite",
      "late",
    ],
    pending
      ? [
          "One outdated invite · 3 of 4 verified",
          `Only the organizer can change the ${k}. Correct WhatsApp, then check that a new process recovers the decision.`,
          "Fix WhatsApp & verify",
          "fix",
        ]
      : [
          "All four copies corrected",
          "Recover the approved decision and the corrected invitation from Blackboard.",
          "Verify recovery",
          "proof",
        ],
    [
      "All four channels verified",
      `A fresh process recovered ${after} and the corrected WhatsApp copy. The original message remains in the timeline.`,
      "Finish demo",
      "leave",
    ],
  ][step - 1];
  const evidence =
    step === 3
      ? `<div class="forward"><small>${ic("chat")} WHATSAPP · FORWARDED</small>Join us at ${fmt(original, "venue")} on ${fmt(original, "date")} at ${fmt(original, "time")} for Pulse Fest ’26!</div>`
      : step === 4 && pending
        ? `<div class="decision"><div><small>FORWARDED ${k.toUpperCase()}</small><del>${fmt(arrival.details, k)}</del></div>${ic("arrow")}<div><small>ORGANIZER APPROVED</small><strong>${after}</strong></div></div>`
        : "";
  return `<div class="guide"><section><small>Guided Demo · ${scenario.label.toUpperCase()} · ${step} / 5</small><h2>${title}</h2>${caption}${evidence}</section><div class=guideActions><button class=primary data-action="${action}">${cta} ${ic("arrow")}</button><button data-action="judge">Switch scenario</button></div></div>${irysNetwork(s, k)}`;
}
function confirmScenario() {
  const k = selectedScenario();
  const details = { ...s.approved, [k]: scenarios[k].value };
  show(
    "Confirm " + scenarios[k].label.toLowerCase(),
    `<p>${fmt(s.approved, k)} → <strong>${fmt(details, k)}</strong></p><p>Updated event</p>${info(details)}<p>Only the ${k} will change.</p>`,
    "Confirm & save",
    () => sync("approve", { details }),
  );
}
