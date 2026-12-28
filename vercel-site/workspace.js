/* global forgetView, accountTabs */
function sessionChanged() {
  accountTabs?.postMessage("changed");
  forgetView();
}
window.hostedWorkspace = async function workspaceStart() {
  const fragment = new URLSearchParams(location.hash.slice(1));
  const create = location.hash === "#create";
  if (location.hash && !create)
    history.replaceState(null, "", location.pathname);
  if (fragment.get("type") === "recovery" || fragment.has("error_code")) {
    const access = fragment.get("access_token");
    return recoveryForm(
      "",
      access,
      access ? "" : "This link has expired. Request a new one.",
    );
  }
  try {
    await loadAccount();
    if (!personalName) return hostedLogin(false);
    if (create) history.replaceState(null, "", location.pathname);
    await refreshEvents();
    if (!catalog.some((e) => e.id === selectedEvent)) selectEvent("");
    if (!selectedEvent && catalog.some((e) => !e.demo))
      selectEvent(catalog.find((e) => !e.demo).id);
    if (selectedEvent) {
      await sync();
      if (create) actions.create();
      return;
    }
    main.innerHTML =
      '<section class="trust workspaceIntro"><h1>Your events</h1><p>Create your first private event to check a poster, website, WhatsApp message and email against one approved decision.</p><button class="primary" data-action="create">Create event</button><button data-action="personal">Account</button><p><a href="/checker">Explore Pulse Fest</a> · <a href="/organizer#judge">Judge demo</a></p></section>';
    if (create) actions.create();
  } catch {
    main.innerHTML =
      '<section class="trust workspaceIntro"><h1>Workspace unavailable</h1><p role="alert">The account service is unavailable. Try again later or check a message without saving it.</p><a href="/checker">Open invite checker</a></section>';
  }
};
function hostedLogin(register) {
  main.innerHTML = `<section class="trust workspaceIntro">
 <small>Organizer workspace</small><h1>${register ? "Create your account" : "Sign in"}</h1>
 <p>Keep your events, posters and approved details private. Hosted accounts are separate from local accounts.</p>
 <form id="hostedLogin" method="post">
 <label>Email<input name="username" type="email" autocomplete="username" maxlength="254" required></label>
 <label>Password<input name="password" type="password" autocomplete="${register ? "new" : "current"}-password" minlength="12" maxlength="128" required></label>
 ${register ? "<p>Use at least 12 characters. Check your email to confirm your account.</p>" : ""}
 <p role="alert"></p>
 <button class="primary">${register ? "Create account" : "Sign in"}</button></form>
 <button id="alternate">${register ? "Already registered? Sign in" : "Create an account"}</button>
 ${register ? "" : '<button id="haveCode">Enter an email code</button><button id="forgot">Forgot password?</button>'}
 <p><a href="/checker">Explore Pulse Fest without signing in</a></p></section>`;
  const form = $("#hostedLogin");
  const other = $("#alternate");
  const haveCode = $("#haveCode");
  if ($("#forgot"))
    $("#forgot").onclick = () => recoveryForm(form.elements.username.value);
  if (haveCode)
    haveCode.onclick = () => verifyEmail(form.elements.username.value);
  other.onclick = () => hostedLogin(!register);
  form.onsubmit = async (event) => {
    event.preventDefault();
    const message = form.querySelector("[role=alert]");
    const button = form.querySelector("button");
    if (button.disabled) return;
    button.disabled = other.disabled = true;
    if (haveCode) haveCode.disabled = true;
    message.textContent = "";
    try {
      const response = await fetch(
        "/api/account/" + (register ? "register" : "login"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(Object.fromEntries(new FormData(form))),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        message.textContent = result.error || "Please try again.";
        return;
      }
      if (result.confirmation) {
        verifyEmail(form.elements.username.value);
        return;
      }
      if (result.ok !== true) throw Error("Session unavailable");
      sessionChanged();
    } catch {
      message.textContent =
        "Could not sign in. Check your connection and try again.";
    } finally {
      button.disabled = other.disabled = false;
      if (haveCode) haveCode.disabled = false;
    }
  };
}

function verifyEmail(email) {
  main.innerHTML = `<section class="trust workspaceIntro">
 <small>Organizer workspace</small><h1>Verify your email</h1>
 <p>Enter the code from your EventSync email. Already verified? Sign in with your password. Existing accounts won’t receive a new signup code.</p>
 <form id="hostedLogin" method="post">
 <label>Email<input name="username" type="email" autocomplete="email" maxlength="254" required></label>
 <label>Verification code<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10" title="Enter the 6 to 10 digits from your email" required></label>
 <p role="alert"></p><p role="status"></p>
 <button class="primary">Verify email</button>
 <button value="resend" formnovalidate>Resend code</button></form>
 <button id="alternate">Back to sign in</button></section>`;
  const form = $("#hostedLogin");
  const { username, code } = form.elements;
  username.value = email;
  (email ? code : username).focus();
  $("#alternate").onclick = () => hostedLogin(false);
  const buttons = main.querySelectorAll("button");
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (buttons[0].disabled) return;
    const resend = event.submitter?.value === "resend";
    if (!username.reportValidity()) return;
    const error = form.querySelector("[role=alert]");
    const status = form.querySelector("[role=status]");
    error.textContent = "";
    status.textContent = resend ? "Requesting a new code…" : "Checking code…";
    buttons.forEach((b) => (b.disabled = true));
    username.readOnly = code.readOnly = true;
    try {
      const response = await fetch(
        "/api/account/" + (resend ? "resend" : "verify"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: username.value,
            ...(!resend && { code: code.value }),
          }),
        },
      );
      const result = await response.json();
      status.textContent = "";
      if (!response.ok) {
        error.textContent = result.error || "Please try again.";
        return;
      }
      if (!resend) {
        if (result.ok !== true) throw Error("Session unavailable");
        return sessionChanged();
      }
      status.textContent = "Check your inbox for the latest message.";
      code.value = "";
    } catch {
      status.textContent = "";
      error.textContent = "Check your connection and try again.";
    } finally {
      buttons.forEach((b) => (b.disabled = false));
      username.readOnly = code.readOnly = false;
      code.focus();
    }
  };
}

function recoveryForm(email, access = null, error = "") {
  main.innerHTML = `<section class="trust workspaceIntro"><small>Organizer workspace</small>
  <h1>${access ? "Choose a new password" : "Reset your password"}</h1>
  <form method="post" id="recovery">
  ${access ? '<label>New password<input type="password" name="password" autocomplete="new-password" minlength="12" maxlength="128" required></label><p>Use at least 12 characters.</p><label>Confirm password<input type="password" name="repeat" autocomplete="new-password" required maxlength="128"></label>' : '<label>Account email<input name="username" type="email" required autocomplete="username" maxlength="254"></label>'}
  <p role="alert"></p><p role="status"></p>
  <button class="primary">${access ? "Save password" : "Send reset link"}</button></form>
  <button id="backLogin">Back to sign in</button></section>`;
  const form = $("#recovery"),
    button = form.querySelector("button"),
    alert = form.querySelector("[role=alert]"),
    status = form.querySelector("[role=status]");
  if (!access) form.elements.username.value = email;
  alert.textContent = error;
  $("#backLogin").onclick = () => hostedLogin(false);
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (button.disabled) return;
    const { password, repeat, username } = form.elements;
    if (access && password.value !== repeat.value) {
      alert.textContent = "Passwords must match.";
      repeat.focus();
      return;
    }
    alert.textContent = "";
    button.disabled = true;
    status.textContent = access
      ? "Updating password…"
      : "Requesting reset link…";
    try {
      const r = await fetch("/api/account/" + (access ? "reset" : "recover"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          access
            ? { access, password: password.value }
            : { username: username.value },
        ),
      });
      const result = await r.json();
      if (!r.ok || !result.ok) {
        alert.textContent = result.error || "Please try again.";
        status.textContent = "";
        button.disabled = false;
        return;
      }
      form.reset();
      if (access) {
        access = null;
        accountTabs?.postMessage("changed");
      }
      status.textContent = password
        ? "Password updated. Sign in with your new password."
        : "If this address is registered, check your inbox and spam folder for a reset link.";
      button.hidden = true;
      form.querySelectorAll("label").forEach((label) => (label.hidden = true));
      $("#backLogin").focus();
    } catch {
      status.textContent = "";
      alert.textContent = "Check your connection and try again.";
      button.disabled = false;
    }
  };
}
