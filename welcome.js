if (
  /^#(account|demo|brief|review|qr|check[0-3]|create|poster|pack|replay)$/.test(
    location.hash,
  )
)
  location.replace("/checker" + location.hash);
const menu = document.querySelector("header button");
function toggleNav(open) {
  menu.setAttribute("aria-expanded", String(open));
}
menu.onclick = () => toggleNav(menu.getAttribute("aria-expanded") !== "true");
document.addEventListener("click", (e) => {
  if (!menu.contains(e.target)) toggleNav(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    toggleNav(false);
    menu.focus();
  }
});
if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver((entries) =>
    entries.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add("shown");
        observer.unobserve(e.target);
      }
    }),
  );
  document.querySelectorAll("article").forEach((el) => observer.observe(el));
}

function festivalStory() {
  const get = (s) => document.querySelector(s),
    cards = [...document.querySelectorAll(".sample")],
    nodes = [...document.querySelectorAll(".node")];
  const move = get("#move"),
    action = get("#action"),
    late = get("#late"),
    reset = get(".reset"),
    feedback = get("#feedback");
  const old = "North Lawn",
    next = "Central Arena";
  let board,
    phase = 0,
    busy = false;
  async function read(route, options) {
    const res = await fetch(route, {
      cache: "no-store",
      signal: AbortSignal.timeout(21000),
      ...options,
    });
    if (!res.ok) throw Error();
    return res.json();
  }
  async function step(kind, params = {}) {
    const base = kind === "judge" ? await read("/api") : board;
    const route =
      kind === "judge" ? "/api" : "/api?judge=" + encodeURIComponent(base.id);
    const result = await read(route, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: base.id,
        revision: base.revision,
        action: kind,
        ...params,
      }),
    });
    if (kind !== "proof") board = result;
    return result;
  }
  function label(button, txt) {
    button.replaceChildren(
      document.createTextNode(txt),
      button.querySelector("svg"),
    );
  }
  function scrollToStage(memory = false) {
    const title = get(memory ? ".memory h2" : "#summary");
    title.focus({ preventScroll: true });
    get(memory ? "#memory" : "#how").scrollIntoView();
  }
  function enable() {
    move.disabled = busy;
    action.disabled = busy;
    reset.disabled = busy || (!phase && !board);
    late.disabled = busy || phase < 2;
  }
  function display() {
    const venue = board?.approved.venue || old;
    const changed = venue === next;
    const conflicts = cards.filter((el, i) => {
      const value = board?.cards[i].venue || old,
        conflict = value !== venue;
      el.classList.toggle("outdated", conflict);
      el.querySelector("b").textContent = value;
      el.querySelector(".state").textContent = conflict
        ? "Outdated → " + venue
        : changed
          ? "Corrected"
          : "Matches approval";
      return conflict;
    }).length;
    document.body.classList.toggle("moved", changed);
    get(".notice del").hidden = !changed;
    get(".notice b").textContent = venue;
    get(".done b").textContent = conflicts
      ? conflicts + " outdated"
      : "4 invites match";
    get(".done").classList.toggle("warn", !!conflicts);
    get(".done path").setAttribute(
      "d",
      conflicts ? "M12 4v10m0 5v1" : "m5 12 4 4 10-10",
    );
    get("#summary").textContent = [
      "Four invites. One venue.",
      "Four outdated invites.",
      "Four corrections ready.",
      "One old invite returned.",
      "One old invite returned.",
    ][phase];
    get("#explain").textContent = [
      "Rain is coming. Move the festival indoors and watch what happens to the four announcements.",
      "Central Arena is approved. All four invites still point to North Lawn.",
      "All four demo copies now say Central Arena. Try bringing back an old WhatsApp message.",
      "Only WhatsApp says North Lawn. The other three still match Central Arena.",
      "Only WhatsApp says North Lawn. The other three still match Central Arena.",
    ][phase];
    label(move, phase ? "View announcements" : "Move to Central Arena");
    label(
      action,
      [
        "Move to Central Arena",
        "Fix all four",
        "Test the old invite",
        "Retry Irys read",
        "See Irys result",
      ][phase],
    );
    label(
      late,
      phase === 4
        ? "Restart demo"
        : phase === 3
          ? "Retry Irys read"
          : "Test the old invite",
    );
    nodes[1].querySelector("b").textContent = changed
      ? venue
      : "Awaiting change";
    nodes[2].querySelector("b").textContent =
      phase >= 3 ? board.cards[2].venue + " · Outdated" : "Waiting for invite";
    nodes[3].querySelector("b").textContent =
      phase === 4
        ? venue + " · Still approved"
        : phase === 3
          ? "Reading board ID…"
          : phase === 2
            ? "Ready to test"
            : "Complete the demo above";
    get(".memory p").textContent =
      phase === 4
        ? "The old message was flagged. A fresh process recovered Central Arena using only the Irys board ID."
        : "A volunteer forwards the old WhatsApp invite. Can it undo the organizer’s decision?";
    nodes.forEach((n, i) =>
      n.classList.toggle("active", phase >= [0, 1, 3, 4][i]),
    );
    get("#aiNext").hidden = phase !== 4;
    get("#receipt").textContent = board ? "Board " + board.id : "";
    enable();
  }
  async function advance() {
    if (busy) return;
    if (phase === 4) return scrollToStage(true);
    busy = true;
    enable();
    try {
      if (!phase) {
        feedback.textContent = "Opening an isolated Pulse Fest demo…";
        await step("judge", { scenario: "venue" });
        feedback.textContent = "Saving the move to Irys…";
        await step("approve", { details: { ...board.approved, venue: next } });
        phase = 1;
        display();
        feedback.textContent = "Central Arena approved · 4 outdated invites";
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
          await new Promise((resolve) => setTimeout(resolve, 1450));
        scrollToStage();
      } else if (phase === 1) {
        feedback.textContent = "Updating the four demo copies…";
        await step("all");
        phase = 2;
        display();
        scrollToStage();
      } else {
        scrollToStage(true);
        if (phase === 2) {
          feedback.textContent = "Checking the old WhatsApp forward…";
          await step("late");
          phase = 3;
          display();
        }
        feedback.textContent = "A fresh process is reading the board by ID…";
        const proof = await step("proof");
        if (
          !proof.match ||
          proof.id !== board.id ||
          proof.approved.venue !== next ||
          board.cards[2].venue !== old
        )
          throw Error();
        phase = 4;
        display();
        get("#receipt").textContent +=
          " · " +
          proof.count +
          " entries · Reader PID " +
          proof.pid +
          " · " +
          proof.elapsed +
          " ms · Approval " +
          proof.approvalEntry +
          " · Late evidence " +
          proof.latestEvidence;
        get(".memory p").textContent =
          "The last message says " +
          board.cards[2].venue +
          ". A fresh reader recovered " +
          proof.approved.venue +
          " from the organizer’s approval. An ID alone gives a stateless checker no reference.";
      }
      feedback.textContent = "";
    } catch {
      feedback.textContent =
        "Couldn’t confirm the demo with Irys. Try again or reset.";
      if (phase === 3)
        nodes[3].querySelector("b").textContent = "Read unconfirmed";
    } finally {
      busy = false;
      enable();
    }
  }
  move.onclick = () => (phase ? scrollToStage() : advance());
  action.onclick = advance;
  late.onclick = () => (phase === 4 ? reset.click() : advance());
  reset.onclick = () => {
    board = null;
    phase = 0;
    feedback.textContent = "";
    display();
    move.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  };
  display();
}
if (document.querySelector("#move")) festivalStory();
