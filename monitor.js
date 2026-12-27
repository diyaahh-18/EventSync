function signal(name, detail) {
  window.dispatchEvent(new CustomEvent("eventsync:" + name, { detail }));
}
function fallback() {
  signal("error", { type: "ui_failure" });
  const target = document.querySelector("main");
  if (!target || document.getElementById("retry")) return;
  fetch("/api/errors", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify("ui_failure"),
    keepalive: true,
  }).catch(() => {});
  const retry = document.createElement("button");
  retry.id = "retry";
  retry.textContent = "Reload EventSync";
  retry.onclick = () => location.reload();
  const message = document.createElement("p");
  message.setAttribute("role", "alert");
  message.textContent = "Unable to display this event. Reload to try again.";
  document.querySelectorAll("dialog[open]").forEach((d) => d.close());
  target.replaceChildren(message, retry);
}
window.addEventListener("error", fallback);
window.addEventListener("unhandledrejection", fallback);
document.addEventListener("submit", (e) => e.preventDefault());
document.getElementById("logout")?.addEventListener("click", async () => {
  const result = await fetch("/api/logout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  if (result.ok || result.status === 401) {
    if (typeof BroadcastChannel === "function")
      new BroadcastChannel("eventsync-account").postMessage("logout");
    sessionStorage.clear();
    location.replace("/login");
  } else fallback();
});
