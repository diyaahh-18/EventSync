function inspectBoard() {
  show(
    "Blackboard inspector",
    `<p>${esc(s.profile.name)} · Board ID <code>${s.id}</code> · ${s.entries.length} saved records</p><strong>${info(s.approved)}</strong><p>This is the approved event. The records below show how it changed and which announcements were corrected. Newest first.</p><p>Irys Blackboard returned these records through <code>bb_get_state</code>, its read command.</p>` +
      s.entries
        .slice()
        .reverse()
        .map((entry) => {
          const e = JSON.parse(entry.content);
          return `<details><summary><code>${esc(entry.id)}</code> · ${esc(e.kind)} · ${esc(e.source)}</summary>${e.index != null ? names[e.index] + "<br>" : ""}${info(e.details)}<p>${new Date(e.at).toLocaleString()}</p><pre>${esc(JSON.stringify(entry, null, 2))}</pre></details>`;
        })
        .join(""),
    "Run live proof",
    proof,
  );
  modal.scrollTop = 0;
}
function proofView(saved, result) {
  const original = saved.events[0].details;
  const changes = keys.filter((k) => saved.approved[k] !== original[k]);
  const late = saved.events.findLast((e) => e.kind === "arrival");
  const retained =
    late && changes.find((k) => late.details[k] !== saved.approved[k]);
  const rows = keys
    .map(
      (k) => `<div class="memoryRow ${changes.includes(k) ? "keyChange" : ""}">
 <span>${ic(k === "venue" ? "pin" : k)}${k}</span><b>${fmt(saved.approved, k)}</b>
 <b>${result ? fmt(result.approved, k) + ic("check") : '<span class="reading">Reading…</span>'}</b></div>`,
    )
    .join("");
  return `<div class=memory>
 <p>${result ? "A fresh process recovered the same event using only the board ID." : "Starting a fresh process with only the board ID. Reading the saved event from Irys Blackboard…"}</p>
 <div class="route ${result ? "complete" : ""}"><span>${ic("db")} Board ${saved.id}</span><i></i><span>${ic(result ? "check" : "history")}${result ? "Recovered" : "Reading"}</span></div>
 <div class=memoryTable><div class="memoryRow headings"><span>Detail</span><b>Before restart</b><b>After restart</b></div>${rows}</div>
 ${
   result
     ? `<div class=proofCounts><span><b>${saved.checks ? saved.checks.filter(Boolean).length : saved.cards.length}/${saved.cards.length}</b> channel copies recovered</span><span><b>${result.count}</b> history records recovered</span></div>
 ${retained ? `<div class=remembered><small>OLD INVITATION · ${retained.toUpperCase()}</small><div><del>${fmt(late.details, retained)}</del> ${ic("arrow")} <strong>${fmt(result.approved, retained)}</strong></div>The old WhatsApp message stayed in history. The organizer’s decision still stands.</div>` : ""}
 <details><summary>How did EventSync check?</summary><p>The dashboard stayed open. ${document.documentElement.hasAttribute("data-hosted") ? "EventSync restored the saved Blackboard file from Supabase. " : ""}A new reader started its own Irys Blackboard MCP server and called bb_get_state. It received no event details or original evidence as input.</p><p>Process ${result.pid} · ${result.elapsed} ms · All decisions, copies and records matched.</p><code>node board.mjs ${result.id}</code></details>`
     : ""
 }</div>`;
}
async function proof() {
  const saved = s;
  show("Checking what survived", proofView(saved), "Checking…", () => {});
  modal.scrollTop = 0;
  modal.querySelector(".primary").disabled = true;
  const view = modal.querySelector(".memory");
  try {
    const r = await fetch(endpoint(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: saved.id,
        revision: saved.revision,
        action: "proof",
      }),
    });
    if (r.status === 401) {
      location.reload();
      return;
    }
    if (!r.ok) throw Error();
    const result = await r.json();
    if (!modal.open || !view.isConnected) return;
    if (
      !result.match ||
      result.id !== saved.id ||
      result.count !== saved.events.length ||
      keys.some((k) => saved.approved[k] !== result.approved[k])
    )
      throw Error();
    if (
      judge &&
      s.events.some((e) => e.kind === "arrival") &&
      s.cards.every((d) => !diff(d).length)
    ) {
      passed = true;
      render();
    }
    show("Persistence verified", proofView(saved, result), "Done", () =>
      modal.close(),
    );
    const replay = modal.querySelector(".actions button");
    replay.textContent = "Run again";
    delete replay.dataset.action;
    replay.onclick = proof;
    modal.scrollTop = 0;
  } catch {
    if (modal.open && view.isConnected)
      show(
        "Recovery unverified",
        "<p>Unable to confirm an exact match. Reload the board and try again.</p>",
        "Reload",
        () => sync(),
      );
  }
}
