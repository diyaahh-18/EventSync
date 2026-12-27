async function makeOcr() {
  if (!window.Tesseract) {
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.onload = resolve;
      script.onerror = reject;
      script.src = "/ocr/engine.js";
      document.head.append(script);
    });
  }
  const base = location.origin + "/ocr";
  let worker;
  try {
    worker = await window.Tesseract.createWorker("eng", 1, {
      workerPath: base + "/worker.js",
      corePath: base,
      langPath: base,
      workerBlobURL: false,
    });

    await worker.setParameters({ tessedit_pageseg_mode: "11" });
    return worker;
  } catch (error) {
    await worker?.terminate();
    throw error;
  }
}
// Serialize recognition to avoid sharing a worker across simultaneous jobs.
let ocrReady,
  ocrIdle,
  ocrJobs = Promise.resolve(),
  pendingJobs = 0;
function releaseOcr() {
  const job = ocrReady;
  ocrReady = null;
  job?.then((w) => w.terminate()).catch(() => {});
}
function prepareOcr() {
  clearTimeout(ocrIdle);
  if (!ocrReady)
    ocrReady = makeOcr().catch((error) => {
      ocrReady = null;
      throw error;
    });
  if (!pendingJobs) ocrIdle = setTimeout(releaseOcr, 60000);
  return ocrReady;
}
function readPoster(image, status, locate = false) {
  pendingJobs++;
  clearTimeout(ocrIdle);
  status.textContent = ocrReady
    ? "Reading poster…"
    : "Starting local text recognition…";
  const task = ocrJobs.then(async () => {
    try {
      const worker = await prepareOcr();
      status.textContent = "Reading poster…";
      const result = await worker.recognize(
        image,
        {},
        { text: true, blocks: locate },
      );
      return locate ? result.data.blocks || [] : result.data.text.trim();
    } catch (error) {
      releaseOcr();
      throw error;
    } finally {
      if (!--pendingJobs) ocrIdle = setTimeout(releaseOcr, 60000);
    }
  });
  ocrJobs = task.catch(() => {});
  return task;
}
window.addEventListener("pagehide", releaseOcr);
document.addEventListener("click", (e) => {
  if (e.target.closest("#choosePhoto, input[type=file], #pickImage"))
    prepareOcr().catch(() => {});
});
function openScanner() {
  let mode = 0,
    token = 0,
    preview;
  const drafts = ["", "", ""];
  modal.innerHTML = `<div class=scan><div class=row><h2>Check announcement</h2><button aria-label="Close" class=close>×</button></div>
 <div class=sources>${["Poster", "WhatsApp", "Email"].map((name, i) => `<button>${ic(["insta", "chat", "mail"][i])}${name}</button>`).join("")}</div>
 <div class=upload><label>Choose a poster · PNG, JPEG or WebP up to 10 MB<input type=file accept="image/png,image/jpeg,image/webp"></label><img width=480 height=190 hidden alt="Uploaded poster"></div>
 <label class=prompt for=copy></label><textarea id=copy maxlength=20000 rows=5></textarea>
 <div class=hint aria-live=polite></div>
 <div class=actions><button class=example>Try sample</button><button class=primary>Check for conflicts</button></div>
 <div class=report aria-live=polite></div>
 <p>Checked in this browser only. Nothing saved or sent.</p></div>`;
  const q = (k) => modal.querySelector(k),
    copy = q("textarea"),
    report = q(".report"),
    hint = q(".hint"),
    check = q(".primary"),
    file = q("input"),
    img = q("img");
  const tabs = Array.from(modal.querySelectorAll(".sources button"));
  q(".close").onclick = () => modal.close();
  modal.addEventListener(
    "close",
    () => {
      token++;
      URL.revokeObjectURL(preview);
      modal.innerHTML = "";
    },
    { once: true },
  );
  function reset() {
    report.innerHTML = "";
    hint.textContent = "";
    check.disabled = false;
    token++;
  }
  tabs.forEach(
    (tab, i) =>
      (tab.onclick = () => {
        drafts[mode] = copy.value;
        mode = i;
        reset();
        copy.value = drafts[i];
        tabs.forEach((b, j) => b.setAttribute("aria-pressed", i === j));
        q(".upload").hidden = i !== 0;
        q(".prompt").textContent = [
          "Review or enter poster text",
          "Paste a WhatsApp invitation",
          "Paste the email subject and body",
        ][i];
        copy.placeholder =
          "Venue: North Lawn\nDate: Oct 24, 2026\nTime: 6:00 PM";
      }),
  );
  copy.oninput = reset;
  q(".example").onclick = () => {
    reset();
    const sample = s.events[0].details;
    const venue =
      sample.venue === s.approved.venue
        ? sample.venue === "North Lawn"
          ? "South Hall"
          : "North Lawn"
        : sample.venue;
    const line =
      "Venue: " + venue + "\nDate: " + sample.date + "\nTime: " + sample.time;
    copy.value = [
      s.profile.name.toUpperCase() + "\n" + line,
      "🎉 Join us at " +
        venue +
        " on " +
        sample.date +
        " at " +
        sample.time +
        "!",
      "Subject: " + s.profile.name + "\n" + line,
    ][mode];
  };
  file.onchange = async () => {
    const f = file.files[0];
    if (!f) return;
    reset();
    copy.value = "";
    file.value = "";
    img.hidden = true;
    URL.revokeObjectURL(preview);
    if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 10485760) {
      hint.textContent = "Choose a PNG, JPEG or WebP up to 10 MB.";
      return;
    }
    const id = token;
    check.disabled = true;
    hint.textContent = "Loading local English OCR…";
    try {
      img.src = preview = URL.createObjectURL(f);
      await img.decode();
      if (id !== token) return;
      img.hidden = false;
      if (img.naturalWidth * img.naturalHeight > 24000000) throw Error();
      const canvas = document.createElement("canvas");
      const scale = Math.min(
        2,
        2400 / Math.max(img.naturalWidth, img.naturalHeight),
      );
      canvas.width = img.naturalWidth * scale;
      canvas.height = img.naturalHeight * scale;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const text = await readPoster(canvas, hint);
      if (id !== token) return;
      copy.value = text;
      if (text) await scan();
      else
        hint.textContent =
          "No readable text. Try a clearer image or enter the text.";
    } catch {
      if (id === token)
        hint.textContent =
          "Could not read this image. Try another or enter the text.";
    } finally {
      if (id === token) check.disabled = false;
    }
  };
  async function scan() {
    reset();
    const id = token,
      text = copy.value;
    if (!text.trim()) {
      hint.textContent = "Add announcement text first.";
      return;
    }
    if (text.length > 20000) {
      hint.textContent = "Shorten the text to 20,000 characters.";
      return;
    }
    check.disabled = true;
    hint.textContent = "Checking the latest approval…";
    try {
      const board = await latestDecision();
      if (id !== token) return;
      if (s.id !== board.id || s.revision !== board.revision) {
        s = board;
        render();
      }
      const hits = findFields(text, board),
        bad = hits.filter((h) => !h.match);
      const venues = new Set(
        hits.filter((h) => h.key === "venue").map((h) => h.value.toLowerCase()),
      );
      if (venues.size > 1) {
        hint.textContent =
          "Confirm a single venue before correcting this announcement.";
        report.innerHTML =
          "<h3 class=partial>Multiple venues found</h3><pre>" +
          esc(text) +
          "</pre>";
        return;
      }
      const missing = keys.filter((k) => !hits.some((h) => h.key === k));
      let highlighted = "",
        corrected = "",
        pos = 0;
      for (const h of bad) {
        const gap = esc(text.slice(pos, h.start));
        highlighted += gap + "<mark>" + esc(h.raw) + "</mark>";
        corrected += gap + fmt(board.approved, h.key);
        pos = h.end;
      }
      const tail = esc(text.slice(pos));
      const title = bad.length
        ? bad.length + " conflict" + (bad.length === 1 ? "" : "s")
        : missing.length
          ? "Incomplete details"
          : "All three fields match";
      hint.textContent =
        mode === 0
          ? "Check the OCR text for mistakes. Edit it above to recheck."
          : "";
      report.innerHTML = `<h3 class="${bad.length ? "bad" : missing.length ? "partial" : "ok"}">${title}</h3>
    <p>Approved · ${info(board.approved)}</p>
    ${missing.length ? "<p>Not identified: " + missing.join(", ") + ". Review manually.</p>" : ""}
    <pre>${highlighted + tail}</pre>
    ${bad.map((h) => `<div class=change>${h.key} · <del>${esc(h.raw)}</del> → <strong>${fmt(board.approved, h.key)}</strong></div>`).join("")}
    ${bad.length ? "<details><summary>Correction preview</summary><pre>" + corrected + tail + "</pre><button class=copyCorrection>Copy corrected text</button></details>" : ""}
    <p>English text · Use “Venue:” and named months for best results. Check ambiguous dates and multiple times manually.</p>`;
      if (bad.length)
        q(".copyCorrection").onclick = (e) =>
          copyLocal(e.currentTarget, q(".report details pre").textContent);
      report.scrollIntoView({ block: "nearest" });
    } catch {
      if (id === token)
        hint.textContent =
          "Approval unavailable. Reload before checking again.";
    } finally {
      if (id === token) check.disabled = false;
    }
  }
  check.onclick = scan;
  tabs[0].click();
  modal.showModal();
  modal.scrollTop = 0;
}
