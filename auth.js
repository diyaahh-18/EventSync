document.querySelector("form").onsubmit = async (e) => {
  e.preventDefault();
  const alert = document.querySelector("[role=alert]");
  try {
    const r = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: document.querySelector("input").value }),
    });
    if (r.ok) location.replace("/checker");
    else
      alert.textContent =
        r.status === 429
          ? "Please wait one minute."
          : "Could not sign in. Check your password.";
  } catch {
    alert.textContent = "Unable to reach the server.";
  }
};
