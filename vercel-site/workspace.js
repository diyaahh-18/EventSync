/* global forgetView */
window.hostedWorkspace = async function workspaceStart() {
  if (location.hash) history.replaceState(null, "", location.pathname);
  try {
    await loadAccount();
    if (!personalName) return hostedLogin(false);
    await refreshEvents();
    if (!catalog.some((e) => e.id === selectedEvent))
      selectEvent(catalog[0]?.id || "");
    if (selectedEvent) return sync();
    main.innerHTML =
      '<section class="trust workspaceIntro"><h1>Your events</h1><p>Create your first private event to check a poster, website, WhatsApp message and email against one approved decision.</p><button class="primary" data-action="create">Create event</button><button data-action="personal">Account</button></section>';
  } catch {
    main.innerHTML =
      '<section class="trust workspaceIntro"><h1>Workspace unavailable</h1><p role="alert">The account service is unavailable. Try again later or check a message without saving it.</p><a href="/checker">Open invite checker</a></section>';
  }
};
function hostedLogin(register) {
  main.innerHTML = `<section class="trust workspaceIntro">
 <small>Organizer workspace</small><h1>${register ? "Create your account" : "Sign in"}</h1>
 <p>Keep your events, posters and approved details private. Hosted accounts are separate from local accounts.</p>
 <form id="hostedLogin">
 <label>Email<input name="username" type="email" autocomplete="username" maxlength="254" required></label>
 <label>Password<input name="password" type="password" autocomplete="${register ? "new" : "current"}-password" minlength="12" maxlength="128" required></label>
 ${register ? "<p>Use at least 12 characters. Check your email to confirm your account.</p>" : ""}
 <p role="alert"></p>
 <button class="primary">${register ? "Create account" : "Sign in"}</button></form>
 <button id="alternate">${register ? "Already registered? Sign in" : "Create an account"}</button>
 <p><a href="/checker">Check an invite without signing in</a></p></section>`;
  const form = $("#hostedLogin");
  const other = $("#alternate");
  other.onclick = () => hostedLogin(!register);
  form.onsubmit = async (event) => {
    event.preventDefault();
    const message = form.querySelector("[role=alert]");
    const button = form.querySelector("button");
    if (button.disabled) return;
    button.disabled = other.disabled = true;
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
        hostedLogin(false);
        $("#hostedLogin [role=alert]").textContent =
          "Check your inbox for a confirmation link, then sign in.";
        return;
      }
      forgetView();
    } catch {
      message.textContent =
        "Could not sign in. Check your connection and try again.";
    } finally {
      button.disabled = other.disabled = false;
    }
  };
}
