const form = document.querySelector("#checker");
const result = document.querySelector("#result");
const error = document.querySelector("#formError");
form.addEventListener("input", (event) => {
  result.hidden = true;
  error.textContent = "";
  event.target.removeAttribute("aria-invalid");
  event.target.removeAttribute("aria-describedby");
});
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const fields = new FormData(form);
  const approved = {
    venue: String(fields.get("venue")).trim(),
    date: String(fields.get("date")),
    time: String(fields.get("time")),
  };
  for (const name of ["venue", "message"]) {
    if (!String(fields.get(name)).trim()) {
      const input = form.elements.namedItem(name);
      input.setAttribute("aria-invalid", "true");
      input.setAttribute("aria-describedby", "formError");
      error.textContent =
        name === "venue"
          ? "Enter the approved venue."
          : "Paste an announcement to check.";
      input.focus();
      return;
    }
  }
  const text = String(fields.get("message"));
  const { samples } = checkSamples(text, { approved, events: [] });
  const detected = normalizeEvidence(samples, approved);
  const keys = ["venue", "date", "time"];
  const missing = keys.filter((key) => !detected[key]);
  const changed = keys.filter(
    (key) => detected[key] && detected[key] !== approved[key],
  );
  const title = document.createElement("h2");
  title.textContent = changed.length
    ? "Outdated details found"
    : missing.length
      ? "Needs review"
      : "Details match";
  const list = document.createElement("ul");
  for (const key of keys) {
    const row = document.createElement("li");
    row.className = !detected[key]
      ? "review"
      : changed.includes(key)
        ? "conflict"
        : "match";
    row.textContent =
      key[0].toUpperCase() +
      key.slice(1) +
      " · " +
      (!detected[key]
        ? "Not confidently detected"
        : detected[key] === approved[key]
          ? "Matches " + approved[key]
          : detected[key] + " → approved " + approved[key]);
    list.append(row);
  }
  const note = document.createElement("p");
  note.textContent =
    "Review the original announcement before publishing any correction.";
  result.replaceChildren(title, list, note);
  result.hidden = false;
  result.scrollIntoView({ block: "nearest" });
});
