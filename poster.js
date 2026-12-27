let scannerReady;
function loadScanner() {
  if (!scannerReady)
    scannerReady = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "/scanner.js";
      script.onload = resolve;
      script.onerror = () => {
        scannerReady = null;
        reject(Error("Scanner unavailable"));
      };
      document.head.append(script);
    });
  return scannerReady;
}
function extractPoster(text) {
  const lines = text
    .split(/\n/)
    .map((v) => v.trim())
    .filter(Boolean);
  const value = (pattern) =>
    lines.map((line) => line.match(pattern)?.[1]?.trim()).find(Boolean);
  const result = {};
  const hits = window.findFields(text, {
    events: [],
    approved: { venue: "", time: "00:00", date: "2000-01-01" },
  });
  for (const k of keys) {
    const values = new Set(hits.filter((h) => h.key === k).map((h) => h.value));
    if (values.size === 1) result[k] = [...values][0];
  }
  result.organizer =
    value(
      /^(?:organ[is](?:er|ed by)|host(?:ed by)?|presented by)\s*[:–-]?\s+(.+)$/i,
    ) ||
    value(/^(.+?)\s+presents\b/i) ||
    value(/^(.+\b(?:college|university|institute|academy|society|club))$/i);
  result.contact =
    value(/([\w.+-]+@[\w.-]+\.[a-z]{2,})/i) ||
    value(/^contact\s*[:–-]\s*(.+)$/i);
  result.description = value(/^description\s*[:–-]\s*(.+)$/i);
  result.name =
    value(/^(?:event(?: name)?|title)\s*[:–-]\s*(.+)$/i) ||
    lines.find(
      (line) =>
        line !== result.organizer &&
        /[a-z]{3}/i.test(line) &&
        !hits.some((h) => line.includes(h.raw)) &&
        !/@|^(?:venue|where|location|date|time|contact|hosted|organis|organiz|present|description|registration|tickets|www\.|https?:)/i.test(
          line,
        ) &&
        !/\bpresents\b/i.test(line),
    );
  return result;
}
function posterWidget() {
  return `<div class=posterWidget>
 <label>Upload poster <span>Optional · English OCR</span><input type=file accept="image/png,image/jpeg,image/webp" aria-label="Upload event poster"></label>
 <div class=posterState><img width=86 height=108 hidden alt="Selected event poster"><div><p aria-live=polite>PNG, JPEG or WebP up to 10 MB. A resized image is saved with the event on confirmation.</p><button hidden type=button>Remove poster</button></div></div>
 <details hidden><summary>Review extracted text</summary><pre></pre></details></div>`;
}
function bindPoster(upload, onRead) {
  const root = $(".posterWidget"),
    file = root.querySelector("input"),
    image = root.querySelector("img"),
    status = root.querySelector("p"),
    remove = root.querySelector("button"),
    details = root.querySelector("details"),
    form = $(".eventFields"),
    review = modal.querySelector(".primary");
  let version = 0;
  const showImage = () => {
    image.hidden = remove.hidden = !upload.data;
    if (upload.data) image.src = upload.data;
    else image.removeAttribute("src");
    details.hidden = !upload.text;
    details.querySelector("pre").textContent = upload.text || "";
  };
  if (onRead) root.querySelector("label span").textContent = "English OCR";
  showImage();
  if (upload.data)
    status.textContent = "Poster attached. Review the details below.";
  function clear() {
    version++;
    for (const [key, v] of Object.entries(upload.filled || {})) {
      const field = form.elements[key];
      if (field.value === v) field.value = "";
    }
    upload.filled = {};
    upload.data = "";
    upload.text = "";
    review.disabled = Boolean(onRead);
    showImage();
  }
  remove.onclick = () => {
    clear();
    onRead?.();
    status.textContent =
      "Poster removed. Choose a new image or enter details manually.";
  };
  file.onchange = async () => {
    const f = file.files[0];
    if (!f) return;
    file.value = "";
    if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 10485760) {
      status.textContent = "Choose a PNG, JPEG or WebP up to 10 MB.";
      return;
    }
    clear();
    onRead?.();
    const id = version,
      active = () => id === version && root.isConnected && modal.open;
    const url = URL.createObjectURL(f);
    review.disabled = true;
    status.textContent = "Preparing poster…";
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      if (!active()) return;
      if (img.naturalWidth * img.naturalHeight > 24000000) throw Error();
      const canvas = document.createElement("canvas");
      const scale = Math.min(2, 2048 / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d", { alpha: false });
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      let encoded = canvas.toDataURL("image/webp", 0.91);
      if (encoded.length > 2790000)
        encoded = canvas.toDataURL("image/webp", 0.65);
      if (
        !encoded.startsWith("data:image/webp;base64,") ||
        encoded.length > 2790000
      )
        throw Error();
      upload.data = encoded;
      showImage();
      status.textContent = "Reading event details locally…";
      await loadScanner();
      if (!active()) return;
      const raw = await window.readPoster(canvas, {
        set textContent(v) {
          if (active()) status.textContent = v;
        },
      });
      if (!active()) return;
      upload.text = raw;
      showImage();
      if (onRead) {
        status.textContent = raw
          ? "Check the detected fields below."
          : "No readable details. Try a clearer poster.";
        return;
      }
      const filled = [];
      for (const [key, v] of Object.entries(extractPoster(raw))) {
        const field = form.elements[key];
        if (
          !v ||
          field.value.trim() ||
          v.length > field.maxLength ||
          /[<>\p{Cc}\p{Cf}]/u.test(v)
        )
          continue;
        field.value = v;
        if (field.value) {
          upload.filled[key] = v;
          filled.push(labels[key]);
        }
      }
      status.textContent = filled.length
        ? "Filled " +
          filled.join(", ") +
          ". Review each suggestion before saving."
        : "No clear new fields. Check the extracted text and fill in missing details.";
    } catch {
      if (active())
        status.textContent = upload.data
          ? onRead
            ? "OCR unavailable. Saving will flag this poster for review."
            : "Poster attached. OCR unavailable. Enter details manually."
          : "Unable to read this image. Choose a valid image up to 24 megapixels.";
    } finally {
      URL.revokeObjectURL(url);
      if (active()) {
        review.disabled = false;
        onRead?.();
      }
    }
  };
}
function dashboardPoster() {
  if (!s.posterFile) return "";
  const changed =
    diff(s.events[0].details).length ||
    s.profile.name !== s.events[0].profile.name;
  return `<button class=originalPoster data-action="poster"><img src="/api/poster?event=${s.id}" alt="Uploaded poster for ${esc(s.profile.name)}" width=156 height=195><span>${changed ? "Review original poster" : "View original poster"} ↗</span></button>`;
}

document.addEventListener("click", (e) => {
  if (!window.readPoster && e.target.closest("input[type=file], #pickImage"))
    loadScanner()
      .then(() => window.prepareOcr())
      .catch(() => {});
});
