let personalName = null,
  googleEnabled = false,
  googleSetup = false,
  googleScript,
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
  googleEnabled = account.googleEnabled;
  googleSetup = account.googleSetup;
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
  show(
    signup ? "Create a private account" : "Sign in",
    `<p>${create ? "Sign in to create your private event." : "Open your private events on this device."} Pulse Fest is available to everyone.</p>
 ${googleEnabled ? "<div id=googleSlot aria-live=polite>Loading Google sign-in…</div><p class=accountHint>Google and password accounts have separate workspaces. Use the same sign-in method each time.</p><div class=signInDivider>or</div>" : ""}
 <form id=personalForm><label>Username<input name=username required autocomplete=username minlength=3 maxlength=32 pattern="[A-Za-z0-9][A-Za-z0-9_\\-]{2,31}" title="Use 3–32 letters, digits, underscores or hyphens. Start with a letter or digit."></label>
 <label>Password<input name=password required type=password minlength=12 maxlength=128 autocomplete="${signup ? "new-password" : "current-password"}"></label>
 ${signup ? "<p>Use at least 12 characters. Save your password securely. There is no email reset.</p>" : ""}
 <button type=submit hidden>Continue</button></form><p role=alert></p><button id=changeAccount>${signup ? "Already registered? Sign in" : "Create an account"}</button>
 ${googleSetup ? '<details class=googleSetup><summary>Set up Google sign-in</summary><p>Create a Web application client in <a href="https://console.cloud.google.com/auth/clients" target="_blank" rel="noopener noreferrer">Google Auth Platform</a>. Add this authorized JavaScript origin</p><code></code><button type="button" id="copyOrigin">Copy origin</button><p>Set GOOGLE_CLIENT_ID in the server’s .env file and restart EventSync. Leave redirect URIs empty. No client secret is needed.</p></details>' : ""}`,
    signup ? "Create account" : "Sign in",
    () => $("#personalForm").requestSubmit(),
  );
  if (googleEnabled) renderGoogle(create);
  if (googleSetup) {
    $(".googleSetup code").textContent = location.origin;
    $("#copyOrigin").onclick = async (e) => {
      const button = e.currentTarget;
      try {
        await navigator.clipboard.writeText(location.origin);
        button.textContent = "Copied!";
      } catch {
        button.textContent = "Select the origin above to copy";
      }
    };
  }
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
  const googleSlot = $("#googleSlot");
  if (googleSlot) googleSlot.inert = true;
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
    if (googleSlot?.isConnected && modal.open) {
      googleSlot.inert = false;
      if (action === "google") renderGoogle(create);
    }
  }
}

function loadGoogleScript() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!googleScript) {
    googleScript = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const fail = () => {
        clearTimeout(timer);
        script.remove();
        googleScript = null;
        reject(new Error("Google unavailable"));
      };
      const timer = setTimeout(fail, 10000);
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.onload = () => {
        clearTimeout(timer);
        if (window.google?.accounts?.id) resolve();
        else fail();
      };
      script.onerror = fail;
      document.head.append(script);
    });
  }
  return googleScript;
}

async function renderGoogle(create) {
  const slot = $("#googleSlot");
  const active = () => slot.isConnected && modal.open;
  slot.textContent = "Loading Google sign-in…";
  try {
    const [r] = await Promise.all([
      fetch("/api/account/google/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      }),
      loadGoogleScript(),
    ]);
    if (!r.ok) throw Error();
    const { clientId, nonce } = await r.json();
    if (!active()) return;
    const gis = window.google.accounts.id;
    gis.initialize({
      client_id: clientId,
      nonce,
      auto_select: false,
      ux_mode: "popup",
      callback: ({ credential }) => {
        if (active() && credential)
          submitAccount("google", { credential }, create);
      },
    });
    slot.replaceChildren();
    gis.renderButton(slot, {
      type: "standard",
      theme: "outline",
      size: "large",
      text: "continue_with",
      shape: "rectangular",
    });
  } catch {
    if (!active()) return;
    slot.textContent = "Google sign-in unavailable.";
    const retry = document.createElement("button");
    retry.textContent = "Retry";
    retry.onclick = () => renderGoogle(create);
    slot.append(retry);
  }
}
