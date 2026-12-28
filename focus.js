const focused =
  Boolean(window.hostedWorkspace) ||
  ["/", "/checker"].includes(location.pathname);
let draftBoard,
  pendingCheck,
  checkVersion = 0;

function exampleMessage() {
  const old = s.events[0].details;
  return `See you at ${s.profile.name}! 🎉\n\nJoin us at ${old.venue} on ${fmt(old, "date")} at ${fmt(old, "time")}.\n\nBring your friends and your college ID!`;
}
function updateChannels() {
  const area = $("#channels");
  const identity = s.id + ":" + s.revision;
  if (area.dataset.board === identity) return;
  area.dataset.board = identity;
  $("#liveTools").innerHTML = liveTools();
  const { outdated: count, verified, review, empty } = scanSummary(s);
  area.innerHTML = `<div class="channelTop"><h2 id=channelTitle>Announcements</h2>
 <div class="channelCounts" aria-live="polite"><span class=ok>${verified} verified</span>${count ? `<span class=bad>${count} outdated</span>` : ""}${review ? `<span class=pending>${review} need review</span>` : ""}${empty ? `<span>${empty} unchecked</span>` : ""}</div>
 ${s.checks && !s.archived ? `<button id=exportLive class="primary fixDownload">${ic("download")} Fix All</button>` : ""}
 ${count && !s.archived && !s.checks ? "<button id=fixCopies>Fix all locally</button>" : ""}
 <button id=startCheck ${s.checks && !s.archived ? "" : "class=primary"}>${ic("scan")} Check a draft</button></div>
 <div class="channelGrid">${s.cards.map(card).join("")}</div>`;
  bindLive();
  paint();
  $("#startCheck").onclick = () => {
    const input = $("#draft");
    input.focus({ preventScroll: true });
    input.select();
    $("#draftTitle").scrollIntoView({ block: "start" });
  };
  const fix = $("#fixCopies");
  if (fix)
    fix.onclick = () =>
      show(
        "Update local announcements?",
        `<p>Apply the approved details to ${count} outdated ${count === 1 ? "copy" : "copies"}? Your draft and original poster will stay unchanged. Nothing will be sent.</p><strong>${info(s.approved)}</strong>`,
        "Apply locally",
        () => {
          modal.querySelector(".primary").disabled = true;
          sync("all");
        },
      );
}
function reference() {
  updateChannels();
  const target = $(".reference");
  const html = `<div class="eventHeading"><div><small>${esc(s.profile.organizer)}</small><h1>${esc(s.profile.name)}</h1></div><button data-action="${s.archived ? "archive" : "manage"}">${ic("edit")} ${s.archived ? "Restore" : "Edit details"}</button></div>
  <div class="facts">${keys.map((k) => `<div>${ic(k === "venue" ? "pin" : k)}${fmt(s.approved, k)}${k === "time" ? " IST" : ""}</div>`).join("")}</div>`;
  if (target.dataset.content !== html) {
    target.innerHTML = html;
    target.dataset.content = html;
  }
}
function focusMenu() {
  const bar = $(".bar");
  bar.replaceChildren($(".bar strong"));
  bar.insertAdjacentHTML(
    "beforeend",
    eventBar() +
      `<span class=currentKind>${eventLabel()}</span><button id=menuBtn aria-haspopup=dialog aria-label="Event menu">${ic("menu")}</button>`,
  );
  $("#menuBtn").onclick = () => {
    const choices = $(".eventBar");
    modal.innerHTML = `<div class=drawer><div><h2>My events</h2><button aria-label="Close menu" data-action=close>${ic("close")}</button></div></div>`;
    modal.setAttribute("aria-label", "Event menu");
    $(".drawer").append(choices);
    const restore = () => {
      choices.onclick = null;
      if (choices.closest(".drawer")) bar.insertBefore(choices, $("#menuBtn"));
    };
    modal.addEventListener("close", restore, { once: true });
    choices.onclick = (event) => {
      if (!event.target.closest("button")) return;
      restore();
      modal.removeEventListener("close", restore);
      choices.onclick = null;
    };
    modal.showModal();
  };
}
function renderFocus() {
  const draft = draftBoard === s.id ? $("#draft")?.value : undefined;
  draftBoard = s.id;
  document.title = "Check an announcement | EventSync";
  focusMenu();
  main.innerHTML = `<section class="intro reference" aria-label="Approved event"></section>
 <div id=liveTools></div>
 ${document.documentElement.hasAttribute("data-hosted") ? `<div class="hostedTools"><a href="/organizer#judge">Judge demo</a><a href="/organizer">Timeline & tools</a><a href="/studio">Studio</a><button data-action="proof">Persistence proof</button><button data-action="inspect">Inspector</button>${s.checks && !s.archived ? '<button data-action="archive">Archive</button>' : ""}</div>` : ""}
 <section id=channels aria-labelledby=channelTitle></section>
 <h2 id=draftTitle>Check a message or poster</h2>
 <div class=checker id=checker><section class=compose>
 <div class=checkHead><label for=draft>${ic("file")} Your announcement</label><div class=draftActions><button id=tryDemo>Try example</button><button id=clearDraft>Clear</button></div></div>
 <textarea id=draft maxlength=8000 placeholder="Paste a WhatsApp message or email here…"></textarea>
 <div class=postActions><input type=file hidden id=scanImage accept="image/jpeg,image/png,image/webp">${s.events.some((e) => ["original", "approval"].includes(e.kind) && e.details.venue !== s.approved.venue) ? "<button id=tryContext>Try two venues</button>" : ""}<button id=pickImage>${ic("upload")} Upload poster</button>${s.posterFile ? '<button data-action="poster">Saved poster</button>' : ""}<button id=jump hidden></button><span id=localNote aria-live=polite></span></div>
 </section><section id=result aria-live=polite tabindex="-1"></section></div>
 <div class=footnote><span>${ic("db")} Irys Blackboard</span><span>Local copies only</span><button id=quickDemo>${ic("play")} ${document.documentElement.hasAttribute("data-hosted") ? "Quick demo" : "Judge demo"}</button><button id=brief>Project brief</button></div>`;
  reference();

  const input = $("#draft");
  input.value = draft ?? (selectedEvent ? "" : exampleMessage());
  $("#jump").onclick = () => {
    $("#result").focus({ preventScroll: true });
    $("#result").scrollIntoView({ block: "start" });
  };
  input.oninput = () => queueCheck(350);
  $("#quickDemo").onclick = quickDemo;
  if (document.documentElement.hasAttribute("data-hosted")) {
    $(".footnote span:nth-child(2)").textContent = s.checks
      ? liveToken()
        ? "Live link enabled"
        : "Private event"
      : "Synthetic data";
  }
  $("#tryDemo").onclick = () => {
    const run = () => {
      modal.close();
      input.value = exampleMessage();
      queueCheck(350);
      $("#draftTitle").scrollIntoView({ block: "start" });
    };
    if (input.value.trim() && input.value !== exampleMessage())
      show(
        "Replace this draft?",
        "<p>The example will replace your current message.</p>",
        "Use example",
        run,
      );
    else run();
  };
  $("#clearDraft").onclick = () => {
    input.value = "";
    queueCheck(0);
    input.focus();
  };
  if ($("#tryContext"))
    $("#tryContext").onclick = async () => {
      const original = s.id;
      try {
        const board = await latestDecision();
        if (original !== board.id || s.id !== original) return;
        show("AI wording check", '<div id="aiExample"></div>', "Done", () =>
          modal.close(),
        );
        window.venueView.demo($("#aiExample"), board);
        if (!$("#aiExample").children.length)
          $("#aiExample").textContent =
            "This example needs a previous venue. Try Judge Demo.";
      } catch {
        toast("Could not load the current approval.");
      }
    };
  $("#pickImage").onclick = () => $("#scanImage").click();
  $("#scanImage").onchange = checkImage;
  queueCheck(0);
}
function inputConnection(label) {
  return `<div class=inputConnection>${ic("db")} Irys Blackboard<svg aria-hidden=true viewBox="0 0 100 10" preserveAspectRatio="none"><path d="M0 5H100" pathLength="100"/></svg>${ic("file")} ${label}</div>`;
}
function queueCheck(delay) {
  clearTimeout(pendingCheck);
  const version = ++checkVersion;
  const input = $("#draft").value;
  $("#jump").hidden = true;
  $(".checkHead label").innerHTML =
    ic("file") +
    (input === exampleMessage() ? "Example message" : "Your announcement");
  $("#clearDraft").disabled = !input;
  $("#result").innerHTML = input.trim()
    ? `${inputConnection("Message")}<div class=waiting>${ic("scan")} Checking approved details…</div>`
    : `<div class=empty>${ic("scan")}<h2>Ready to check</h2><p>Paste a message or upload a poster to find outdated details.</p><button id=emptyDemo>Try live example</button></div>`;
  if (input.trim())
    pendingCheck = setTimeout(() => checkDraft(version, input), delay);
  else $("#emptyDemo").onclick = () => $("#tryDemo").click();
}
async function latestDecision() {
  const route = endpoint();
  const head = await fetch(route.replace("/api", "/api/current"), {
    cache: "no-store",
  });
  if (!head.ok) throw Error();
  const current = await head.json();
  if (route !== endpoint()) throw Error();
  if (current.id === s.id && current.revision === s.revision) return s;
  const response = await fetch(route, { cache: "no-store" });
  if (!response.ok) throw Error();
  return response.json();
}
async function checkDraft(version, input) {
  try {
    const [board] = await Promise.all([latestDecision(), loadScanner()]);
    if (version !== checkVersion) return;
    s = board;
    reference();
    const hits = window.findFields(input, s);
    const ambiguous = keys.filter(
      (k) =>
        new Set(
          hits
            .filter((h) => h.key === k)
            .map((h) => h.value.toLowerCase() || h.raw),
        ).size > 1,
    );
    const missing = keys.filter((k) => !hits.some((h) => h.key === k));
    const wrong = hits.filter((h) => !h.match && !ambiguous.includes(h.key));
    let position = 0,
      plain = "",
      html = "";
    for (const hit of hits) {
      const prefix = input.slice(position, hit.start);
      const value =
        hit.match || ambiguous.includes(hit.key)
          ? hit.raw
          : hit.key === "venue"
            ? s.approved.venue
            : fmt(s.approved, hit.key);
      plain += prefix + value;
      html +=
        esc(prefix) +
        (ambiguous.includes(hit.key)
          ? `<mark>${esc(hit.raw)}</mark>`
          : hit.match
            ? esc(hit.raw)
            : `<del>${esc(hit.raw)}</del> <ins>${esc(value)}</ins>`);
      position = hit.end;
    }
    plain += input.slice(position);
    html += esc(input.slice(position));
    const review = missing.length || ambiguous.length || s.archived;
    const title = wrong.length
      ? `${wrong.length} outdated detail${wrong.length === 1 ? "" : "s"}`
      : review
        ? "Review needed"
        : "All three details match";
    const note = [
      s.archived ? "This event is archived." : "",
      missing.length ? "Couldn’t identify " + missing.join(", ") + "." : "",
      ambiguous.length
        ? "Multiple values for " +
          ambiguous.join(", ") +
          ". Check the highlighted text."
        : "",
    ]
      .filter(Boolean)
      .join(" ");
    $("#result").innerHTML =
      `<h2 class="${wrong.length ? "incorrect" : review ? "uncertain" : "matched"}">${ic(wrong.length || review ? "alert" : "check")}${title}</h2>
 <div class=revision>${html}</div>${note ? `<p>${note}</p>` : ""}
 ${review ? "" : `<button class=primary id=copyDraft>${wrong.length ? "Copy corrected message" : "Copy message"} ${ic("copy")}</button>`}`;
    if (ambiguous.includes("venue") && !s.archived) {
      const tip = document.createElement("aside");
      tip.className = "aiNote";
      window.venueView.explain(tip, input, s, "Irys approval");
      if (tip.childNodes.length) $("#result").append(tip);
    }
    $("#jump").innerHTML =
      (wrong.length
        ? wrong.length + " to fix"
        : review
          ? "Review"
          : "Matches") + ic("arrow");
    $("#jump").hidden = false;
    const button = $("#copyDraft");
    if (button)
      button.onclick = async () => {
        button.disabled = true;
        try {
          const latest = await latestDecision();
          if (!button.isConnected) return;
          if (latest.id !== board.id || latest.revision !== board.revision) {
            toast("Event changed. Review the new preview before copying.");
            queueCheck(0);
            return;
          }
          await copyLocal(button, plain);
          if (button.isConnected) toast("Message copied to clipboard.");
        } catch {
          toast("Could not verify the event. Try again.");
        } finally {
          button.disabled = false;
        }
      };
  } catch {
    if (version !== checkVersion) return;
    $("#result").innerHTML =
      "<p>Could not verify the latest event details.</p><button id=retryCheck>Retry check</button>";
    $("#retryCheck").onclick = () => queueCheck(0);
  }
}
async function checkImage(e) {
  const file = e.target.files[0],
    button = $("#pickImage"),
    note = $("#localNote");
  e.target.value = "";
  if (!file) return;
  if (
    !/^image\/(jpeg|png|webp)$/.test(file.type) ||
    file.size > 8 * 1024 * 1024
  ) {
    note.textContent = "Choose a JPG, PNG or WebP up to 8 MB.";
    return;
  }
  const url = URL.createObjectURL(file);
  button.disabled = true;
  try {
    const image = new Image();
    image.src = url;
    note.textContent = "Opening poster…";
    $(".compose").classList.add("reading");
    $(".compose").insertAdjacentHTML("beforeend", inputConnection("Poster"));
    await image.decode();
    if (image.naturalWidth * image.naturalHeight > 20000000) throw Error();
    await loadScanner();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext("2d").drawImage(image, 0, 0);
    const blocks = await window.readPoster(canvas, note, true);
    const board = await latestDecision();
    if (!button.isConnected || board.id !== s.id) return;
    s = board;
    reference();
    queueCheck(0);
    if (!modal.open)
      await viewOriginal({
        image,
        lines: blocks.flatMap((b) => b.paragraphs.flatMap((p) => p.lines)),
      });
    note.textContent = "";
  } catch {
    note.textContent = "Couldn’t read poster. Try a smaller, clear image.";
  } finally {
    button.closest(".compose")?.querySelector(".inputConnection")?.remove();
    button.closest(".compose")?.classList.remove("reading");
    URL.revokeObjectURL(url);
    button.disabled = false;
  }
}
