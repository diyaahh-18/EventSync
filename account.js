let personalName = null,
  expiryTimer;
const accountTabs =
  typeof BroadcastChannel === "function"
    ? new BroadcastChannel("eventsync-account")
    : null;
function forgetView() {
  sessionStorage.removeItem("selectedEvent");
  sessionStorage.removeItem("judge");
  document.querySelector("dialog")?.close();
  document.querySelector("main").replaceChildren();
  location.reload();
}
if (accountTabs) accountTabs.onmessage = forgetView;
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
async function loadAccount() {
  const r = await fetch("/api/account");
  if (!r.ok) throw Error();
  const account = await r.json();
  personalName = account.username;
  clearTimeout(expiryTimer);
  if (personalName)
    expiryTimer = setTimeout(
      forgetView,
      Math.max(0, account.expires - Date.now() + 100),
    );
}
function accountDialog(create = false, signup = false) {
  if (personalName) {
    show(
      "Private workspace",
      `<p>Signed in as <strong>${esc(personalName)}</strong>. Only your account can open your private events. Pulse Fest is shared.</p><p role=alert></p>`,
      "Sign out",
      () => submitAccount("logout", {}),
    );
    return;
  }
  if (document.documentElement.hasAttribute("data-hosted")) {
    location.assign("/workspace" + (create ? "#create" : ""));
    return;
  }
  show(
    signup ? "Create a private account" : "Sign in",
    `<p>${create ? "Sign in to create your private event." : "Open your private events on this device."} Pulse Fest is available to everyone.</p>
 <form id=personalForm><label>Username<input name=username required autocomplete=username minlength=3 maxlength=32 pattern="[A-Za-z0-9][A-Za-z0-9_\\-]{2,31}" title="Use 3–32 letters, digits, underscores or hyphens. Start with a letter or digit."></label>
 <label>Password<input name=password required type=password minlength=12 maxlength=128 autocomplete="${signup ? "new-password" : "current-password"}"></label>
 ${signup ? "<p>Use at least 12 characters. Save your password securely. There is no email reset.</p>" : ""}
 <button type=submit hidden>Continue</button></form><p role=alert></p><button id=changeAccount>${signup ? "Already registered? Sign in" : "Create an account"}</button>`,
    signup ? "Create account" : "Sign in",
    () => $("#personalForm").requestSubmit(),
  );
  $("#changeAccount").onclick = () => accountDialog(create, !signup);
  $("#personalForm").onsubmit = (e) => {
    e.preventDefault();
    submitAccount(
      signup ? "register" : "login",
      Object.fromEntries(new FormData(e.target)),
      create,
    );
  };
  modal.querySelector("input").focus();
}
async function submitAccount(action, body, create) {
  const btn = modal.querySelector(".primary");
  if (btn.disabled) return;
  btn.disabled = true;
  const err = modal.querySelector("[role=alert]");
  try {
    const r = await fetch("/api/account/" + action, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await r.json();
    if (!r.ok) {
      err.textContent = result.error || "Unable to sign in.";
      return;
    }
    accountTabs?.postMessage("changed");
    sessionStorage.removeItem("judge");
    if (action === "logout") return forgetView();
    modal.close();
    selectEvent("");
    await refreshEvents();
    if (!personalName) throw Error();
    if (!create) {
      const first = catalog.find((item) => !item.demo && !item.archived);
      if (first) selectEvent(first.id);
    }
    await sync();
    if (create) manageEvent(true);
  } catch {
    if (modal.open) err.textContent = "Connection failed. Please try again.";
    else toast("Sign-in failed. Check that cookies are enabled.");
  } finally {
    btn.disabled = false;
  }
}
