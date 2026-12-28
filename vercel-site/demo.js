if (new URLSearchParams(location.hash.slice(1)).get("type") === "recovery")
  location.replace("/workspace" + location.hash);
const menu = document.querySelector("header button");
if (menu) {
  menu.onclick = () =>
    menu.setAttribute(
      "aria-expanded",
      String(menu.getAttribute("aria-expanded") !== "true"),
    );
  document.addEventListener("click", (event) => {
    if (!menu.contains(event.target))
      menu.setAttribute("aria-expanded", "false");
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      menu.setAttribute("aria-expanded", "false");
      menu.focus();
    }
  });
}

const get = (selector) => document.querySelector(selector);
const cards = [...document.querySelectorAll(".sample")];
const nodes = [...document.querySelectorAll(".node")];
const move = get("#move");
const action = get("#action");
const late = get("#late");
const reset = get(".reset");
const feedback = get("#feedback");
const oldVenue = "North Lawn";
const newVenue = "Central Arena";
let phase = 0;
let dismiss;

function render() {
  const approved = phase ? newVenue : oldVenue;
  const venues = cards.map((_, i) =>
    phase === 1 || (phase === 3 && i === 2) ? oldVenue : approved,
  );
  const conflicts = venues.filter((venue) => venue !== approved).length;
  cards.forEach((card, i) => {
    const outdated = venues[i] !== approved;
    card.classList.toggle("outdated", outdated);
    card.querySelector("b").textContent = venues[i];
    card.querySelector(".state").textContent = outdated
      ? "Outdated → " + approved
      : phase
        ? "Corrected"
        : "Matches approval";
  });
  document.body.classList.toggle("moved", !!phase);
  get(".notice del").hidden = !phase;
  get(".notice b").textContent = approved;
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
  ][phase];
  get("#explain").textContent = [
    "Rain is coming. Move the festival indoors and watch what happens to the four announcements.",
    "Central Arena is approved. All four invites still point to North Lawn.",
    "All four demo copies now say Central Arena. Try bringing back an old WhatsApp message.",
    "Only WhatsApp says North Lawn. The approved venue remains Central Arena.",
  ][phase];
  move.textContent = phase ? "View announcements" : "Move to Central Arena";
  action.textContent = [
    "Move to Central Arena",
    "Fix all four",
    "Test the old invite",
    "Demo complete",
  ][phase];
  action.disabled = phase === 3;
  late.disabled = phase < 2;
  late.textContent = phase === 3 ? "Restart demo" : "Test the old invite →";
  reset.disabled = !phase;
  nodes[1].querySelector("b").textContent = phase
    ? newVenue
    : "Awaiting change";
  nodes[2].querySelector("b").textContent =
    phase === 3 ? oldVenue + " · Outdated" : "Waiting for invite";
  nodes[3].querySelector("b").textContent =
    phase === 3 ? newVenue + " · Still approved" : "Complete the demo above";
  nodes.forEach((node, i) =>
    node.classList.toggle("active", phase >= [0, 1, 3, 3][i]),
  );
  get("#receipt").textContent =
    phase === 3
      ? "Demo result · The late invite cannot change the approval."
      : "";
  clearTimeout(dismiss);
  dismiss = setTimeout(() => {
    feedback.textContent = "";
  }, 3200);
  feedback.textContent = [
    "",
    "Central Arena approved · 4 outdated invites",
    "All four demo copies corrected",
    "Old WhatsApp invite flagged",
  ][phase];
}
function advance() {
  if (phase < 3) phase++;
  render();
  get(phase === 3 ? "#memory" : "#how").scrollIntoView({ behavior: "auto" });
}
function restart() {
  phase = 0;
  render();
  move.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: "auto" });
}
move.onclick = () => (phase ? get("#how").scrollIntoView() : advance());
action.onclick = advance;
late.onclick = () => (phase === 3 ? restart() : advance());
reset.onclick = restart;
render();
