const main = document.querySelector("main");
const codes = ["venue", "date", "time"];
const sets = [
  {
    name: "Pulse Fest",
    approved: { venue: "Central Arena", date: "2026-10-24", time: "18:00" },
    facts: "Central Arena · 24 October 2026 · 6 PM IST",
    old: "North Lawn",
    rows: [
      ["Poster transcript", "Pulse Fest\nNorth Lawn • 24 Oct 2026 • 6 PM", "v"],
      ["Website", "Central Arena | 24 October 2026 | 18:00 IST", ""],
      ["WhatsApp", "Join us at Central Arena on Oct 25, 2026 at 7 PM!", "dt"],
      ["Email", "Meet at Central Arena on October 24, 2026 at 5:30 PM.", "t"],
    ],
  },
  {
    name: "Winter Lights",
    approved: { venue: "East Hall", date: "2026-11-21", time: "17:00" },
    facts: "East Hall · 21 November 2026 · 5 PM IST",
    old: "West Hall",
    rows: [
      [
        "Poster transcript",
        "Winter Lights\nEast Hall • 21 Nov 2026 • 5 PM",
        "",
      ],
      ["Website", "East Hall | 21 November 2026 | 16:30 IST", "t"],
      ["WhatsApp", "Join us at West Hall on Nov 21, 2026 at 5 PM!", "v"],
      ["Email", "Meet at East Hall on November 22, 2026 at 6 PM.", "dt"],
    ],
  },
];
let id,
  rows = [],
  plan,
  round,
  index,
  start,
  consent;
const setView = (html) => {
  main.innerHTML = html;
  main.focus();
  window.scrollTo(0, 0);
};
const on = (id, fn) => (document.getElementById(id).onclick = fn);
function intro() {
  setView(`<small>Voluntary · About 5 minutes</small><h1>Can you catch a stale invite?</h1>
 <p>Help us test how campus teams spot errors. You’ll review two fictional events, once by hand and once with suggestions from EventSync. Each round starts only when you press Start.</p>
 <section><h2>What we measure</h2><p>We time each round and count missed details and incorrect flags. Every copy is supplied as text. This tests the checking step only. You can stop at any time.</p>
 <p>Use the number assigned by the facilitator. No name or contact details are collected. Results stay in this tab until you choose to download and share the CSV. Closing or clearing the tab discards this session. Delete any saved files separately.</p>
 <label>Session number <input id=num type=number value=1 min=1 max=999 required></label>
 <label><input type=checkbox id=agree>I agree to take part and allow private analysis of the results I choose to share.</label>
 <label><input type=checkbox id=public>Optional · I allow my results to be included in anonymous, published totals.</label>
 <div class=actions><button class=blue id=next disabled>Read instructions</button></div></section>`);
  const agree = document.querySelector("#agree"),
    num = document.querySelector("#num");
  main.oninput = () =>
    (document.querySelector("#next").disabled =
      !agree.checked || !num.validity.valid);
  on("next", () => {
    if (!agree.checked || !num.validity.valid) return;
    main.oninput = null;
    id = +num.value;
    consent = document.querySelector("#public").checked;
    const first = Math.floor((id - 1) / 2) % 2,
      assisted = id % 2 === 0;
    plan = [
      [first, assisted],
      [1 - first, !assisted],
    ];
    round = 0;
    prep();
  });
}
function prep() {
  const [which, help] = plan[round];
  setView(`<small>Round ${round + 1} of 2 · ${sets[which].name}</small><h1>${help ? "Review with EventSync" : "Check by hand"}</h1>
 <p>Compare each announcement with its approved details. Select every field that disagrees. If all three details match, select “All match”. Times use IST. You’ll review four announcements one at a time.</p>
 <section><h2>Example</h2>Approved time · 6 PM<br>Message · 18:30<br>Choose <strong>Time</strong>. The same time written as 18:00 would match.</section>
 <p>${help ? "EventSync will show suggestions. You make the final call." : "Use only the approved record and the supplied copy."} Work at your usual pace without outside help. You cannot go back after submitting a copy.</p><button class=blue id=start>Start round ${round + 1}</button>`);
  on("start", () => {
    index = 0;
    start = performance.now();
    task();
  });
}
function task() {
  const [which, help] = plan[round],
    set = sets[which],
    [channel, copy, gold] = set.rows[index];
  let hint = "";
  if (help) {
    const { approved } = set,
      events = [{ details: approved }, { details: { venue: set.old } }];
    const { samples } = checkSamples(copy, { approved, events });
    const fields = normalizeEvidence(samples, approved);
    const { state, changed } = checkSource(
      { cards: [fields], checks: [{ samples }], approved },
      0,
    );
    hint =
      state === "Outdated"
        ? "Check " +
          changed.map((k) => k + " (“" + samples[k] + "”)").join(" and ")
        : state === "Verified"
          ? "All three details match"
          : "Review manually";
  }
  setView(`<small>Round ${round + 1} · ${help ? "EventSync" : "Manual"} &nbsp; / &nbsp; Copy ${index + 1} of 4</small><h1>${set.name}</h1>
 <div class=facts><small>Approved details</small><br>${set.facts}</div>
 <section><small>${channel}</small><p class=copy>${copy}</p>${help ? "<p class=tip>EventSync suggests · " + hint + "</p>" : ""}</section>
 <h2>Which details conflict?</h2><div class=line>${["Venue", "Date", "Time", "All match"].map((s, i) => '<label><input type=checkbox value="' + ["v", "d", "t", "x"][i] + '">' + s + "</label>").join("")}</div>
 <div class=actions><button class=blue id=submit disabled>${index === 3 ? "Finish round" : "Next copy"}</button></div>`);
  const choices = [...main.querySelectorAll("input")],
    submit = document.querySelector("#submit");
  choices.forEach(
    (c, i) =>
      (c.onchange = () => {
        if (c.checked) {
          if (i === 3) choices.slice(0, 3).forEach((x) => (x.checked = false));
          else choices[3].checked = false;
        }
        submit.disabled = !choices.some((x) => x.checked);
      }),
  );
  submit.onclick = () => {
    const chosen = choices
      .filter((c) => c.checked)
      .map((c) => c.value)
      .join("")
      .replace("x", "");
    rows.push({
      session: "S" + id,
      aggregate_ok: consent ? "yes" : "no",
      round: round + 1,
      scenario: which ? "B" : "A",
      method: help ? "assisted" : "manual",
      copy: index + 1,
      expected: gold || "match",
      selected: chosen || "match",
      missed: [...gold].filter((c) => !chosen.includes(c)).length,
      false_flags: [...chosen].filter((c) => !gold.includes(c)).length,
      round_seconds: "",
    });
    if (++index < 4) return task();
    rows.at(-1).round_seconds = ((performance.now() - start) / 1000).toFixed(2);
    if (++round === 1) prep();
    else finish();
  };
}
function finish() {
  const totals = ["manual", "assisted"]
    .map((method) => {
      const a = rows.filter((r) => r.method === method);
      return (
        "<tr><td>" +
        method +
        "</td><td>" +
        a.at(-1).round_seconds +
        " s</td><td>" +
        a.reduce((s, r) => s + r.missed, 0) +
        "</td><td>" +
        a.reduce((s, r) => s + r.false_flags, 0) +
        "</td></tr>"
      );
    })
    .join("");
  setView(`<small>Session S${id} · Complete</small><h1>Thank you for testing.</h1><table><thead><tr><th>Round</th><th>Time</th><th>Missed</th><th>False flags</th></tr></thead><tbody>${totals}</tbody></table><p>Each round contained four conflicting fields. These results describe one session. They cannot establish an overall advantage.</p>
 <p>Discuss with your facilitator. Which check did you trust least? What would make this fit your actual event workflow?</p><button class=blue id=save>Download my results</button><p class=muted>Share the file with the facilitator only if you choose to. Anonymous publication permission · ${consent ? "Yes" : "No"}.</p>`);
  on("save", () => {
    const url = URL.createObjectURL(
      new Blob(
        [
          [
            Object.keys(rows[0]).join(","),
            ...rows.map((r) => Object.values(r).join(",")),
          ].join("\r\n"),
        ],
        { type: "text/csv" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "EventSync-S" + id + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}
on("quit", () => {
  rows = [];
  id = plan = round = index = start = consent = null;
  intro();
});
intro();
