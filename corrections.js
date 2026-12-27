// Keep one decoded poster and its local OCR coordinates in this tab.
let posterCache;
async function readArtwork(id) {
  const image = new Image();
  image.src = "/api/poster?event=" + id;
  await image.decode();
  await loadScanner();
  try {
    const blocks = await window.readPoster(image, {}, true);
    return {
      image,
      lines: blocks.flatMap((b) => b.paragraphs.flatMap((p) => p.lines)),
    };
  } catch {
    return { image, lines: [], failed: true };
  }
}
function artwork(id) {
  const key = id + ":" + s.posterFile;
  if (posterCache?.id !== key) posterCache = { id: key, job: readArtwork(id) };
  return posterCache.job;
}
function regions(lines, board, image) {
  const found = [];
  for (const line of lines) {
    let text = "";
    const words = [];
    for (const w of line.words) {
      if (text) text += " ";
      const start = text.length;
      text += w.text;
      words.push({ ...w.bbox, start, end: text.length, symbols: w.symbols });
    }
    for (const hit of window.findFields(text, board)) {
      if (hit.match) continue;
      const boxes = words
        .filter((w) => w.start < hit.end && w.end > hit.start)
        .flatMap((w) => {
          if (w.symbols?.length === w.end - w.start)
            return w.symbols
              .filter(
                (_, i) => i + w.start >= hit.start && i + w.start < hit.end,
              )
              .map((sym) => sym.bbox);
          return [w];
        });
      if (!boxes.length) continue;
      const [l, t, r, b] = [
        Math.min(...boxes.map((w) => w.x0)),
        Math.min(...boxes.map((w) => w.y0)),
        Math.max(...boxes.map((w) => w.x1)),
        Math.max(...boxes.map((w) => w.y1)),
      ];
      const pad = Math.max(2, Math.round((b - t) * 0.065));
      const x = Math.max(0, l - pad),
        y = Math.max(0, t - pad);
      found.push({
        x,
        y,
        w: Math.min(image.width, r + pad) - x,
        h: Math.min(image.height, b + pad) - y,
        key: hit.key,
        raw: hit.raw,
      });
    }
  }
  return found;
}
function replacement(board, box) {
  const a = board.approved;
  let value = box.key === "venue" ? a.venue : fmt(a, box.key);
  if (box.key === "time" && !/[ap]/i.test(box.raw) && box.raw.includes(":"))
    value = a.time;
  if (box.key === "date") {
    const [year, , day] = a.date.split("-");
    const m = new Date(a.date + "T12:00").toLocaleDateString("en-US", {
      month: /[a-z]{4}/i.test(box.raw) ? "long" : "short",
    });
    if (/^\d{4}-/.test(box.raw)) value = a.date;
    else if (/^\d{1,2}\s+[a-z]/i.test(box.raw))
      value = Number(day) + " " + m + " " + year;
    else if (/^[a-z]/i.test(box.raw))
      value = m + " " + Number(day) + ", " + year;
  }
  if (box.raw && /[A-Z]/.test(box.raw) && box.raw === box.raw.toUpperCase())
    value = value.toUpperCase();
  return value;
}
function patch(ctx, box, value) {
  const { x, y, w, h } = box;
  const img = ctx.getImageData(x, y, w, h),
    p = img.data;
  // Interpolate opposing edges through the lettering. Preserve every pixel outside the box.
  const at = (i, j) => 4 * (j * w + i);
  const out = ctx.createImageData(w, h);
  let ink = [0, 0, 0],
    contrast = -1,
    dark = 0;
  for (let j = 0; j < h; j++) {
    const v = j / Math.max(h - 1, 1);
    for (let i = 0; i < w; i++) {
      const u = i / Math.max(w - 1, 1),
        q = at(i, j);
      let distance = 0;
      for (let c = 0; c < 3; c++) {
        const horizontal = p[at(0, j) + c] * (1 - u) + p[at(w - 1, j) + c] * u;
        const vertical = p[at(i, 0) + c] * (1 - v) + p[at(i, h - 1) + c] * v;
        const bg = horizontal * 0.3 + vertical * 0.7;
        out.data[q + c] = bg;
        distance += (p[q + c] - bg) ** 2;
      }
      out.data[q + 3] = 255;
      if (distance > contrast) {
        contrast = distance;
        ink = [p[q], p[q + 1], p[q + 2]];
      }
      if (distance > 5500) dark++;
    }
  }
  ctx.putImageData(out, x, y);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = "rgb(" + ink.join(",") + ")";
  const weight = dark / (w * h) > 0.245 ? 700 : 400;
  ctx.font = weight + " 100px Arial, sans-serif";
  const met = ctx.measureText(value);
  const scale = Math.min(
    (h * 0.9) /
      (met.actualBoundingBoxAscent + met.actualBoundingBoxDescent || 100),
    (w * 1.35) / Math.max(1, met.width),
  );
  ctx.font = weight + " " + 100 * scale + "px Arial, sans-serif";
  const measure = ctx.measureText(value);
  ctx.textAlign = "center";
  ctx.fillText(
    value,
    x + w / 2,
    y +
      h / 2 +
      (measure.actualBoundingBoxAscent - measure.actualBoundingBoxDescent) / 2,
    w * 0.98,
  );
  ctx.restore();
}
function paintPoster(canvas, image, boxes, board, corrected) {
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  for (const box of boxes) {
    if (corrected) {
      patch(ctx, box, replacement(board, box));
      continue;
    }
    const { x, y, w, h } = box;
    ctx.fillStyle = "rgba(255,28,56,.29)";
    ctx.strokeStyle = "#ff143c";
    ctx.lineWidth = Math.max(3, canvas.width / 250);
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
  }
}
async function highlightUpload(board) {
  const root = $(".originalPoster");
  if (!root) return;
  const label = root.querySelector("span");
  label.textContent = "Checking poster…";
  try {
    const { image, lines, failed } = await artwork(board.id);
    if (!root.isConnected) return;
    const boxes = regions(lines, board, image);
    if (boxes.length) {
      const canvas = document.createElement("canvas");
      paintPoster(canvas, image, boxes, board, false);
      root.querySelector("img").src = canvas.toDataURL("image/webp", 0.9);
      label.textContent = boxes.length + " outdated · Correct poster ↗";
      root.classList.add("posterConflict");
    } else
      label.textContent =
        failed || diff(board.events[0].details).length
          ? "Check poster manually ↗"
          : "View poster ↗";
  } catch {
    label.textContent = "Review poster ↗";
    posterCache = null;
  }
}
async function viewOriginal(upload) {
  const board = s;
  show(
    "Review event poster",
    `<div class="posterEditor">${upload?.image ? "" : `<img class=fullPoster src="/api/poster?event=${board.id}" alt="Original poster">`}<p>Finding dates, times and venues on your artwork…</p></div>`,
    "Done",
    () => modal.close(),
  );
  const root = $(".posterEditor");
  let source;
  try {
    source = upload?.image ? upload : await artwork(board.id);
  } catch {
    root.querySelector("p").textContent =
      "Unable to load poster. Close and try again.";
    return;
  }
  if (!root.isConnected || !modal.open) return;
  const { image, lines, failed } = source;
  const boxes = regions(lines, board, image);
  let corrected = false,
    drawing = false,
    start;
  root.innerHTML = `<div class=posterWorkspace><div><div class=posterTabs><button>Outdated text</button><button>Correction preview</button></div>
 <canvas data-painted="true" class="fullPoster posterCanvas" aria-label="Poster with selected areas"></canvas><label class=wipe>Corrected left · Original right<input type=range min=0 max=100 value=0 aria-label="Poster comparison"></label></div>
 <section><small>APPROVED DETAILS</small><p>${info(board.approved)}</p>
 <div class=patchList></div><div class=manual><select aria-label="Detail to replace"><option value=venue>Venue</option><option value=date>Date</option><option value=time>Time</option></select><button>Draw box</button></div>
 <p class=editorNote aria-live=polite></p>
 <button class="savePoster">Download corrected PNG</button><p>Check the preview before downloading. Fonts and backgrounds are approximated inside each box. The saved artwork stays unchanged.</p></section></div>`;
  const canvas = root.querySelector("canvas"),
    list = root.querySelector(".patchList"),
    note = root.querySelector(".editorNote");
  const tabs = root.querySelectorAll(".posterTabs button"),
    draw = root.querySelector(".manual button"),
    save = root.querySelector(".savePoster");
  const slider = root.querySelector(".wipe input");
  attachPosterDrag(canvas, slider);
  slider.oninput = () => {
    drawing = false;
    corrected = false;
    const split = Math.round((image.naturalWidth * Number(slider.value)) / 100);
    paintPoster(canvas, image, boxes, board, true);
    const ctx = canvas.getContext("2d");
    if (split < canvas.width)
      ctx.drawImage(
        image,
        split,
        0,
        canvas.width - split,
        canvas.height,
        split,
        0,
        canvas.width - split,
        canvas.height,
      );
    if (split > 0 && split < canvas.width) {
      ctx.fillStyle = "#2548cd";
      ctx.fillRect(split, 0, Math.max(3, canvas.width / 400), canvas.height);
    }
    tabs.forEach((t) => t.setAttribute("aria-pressed", "false"));
    draw.textContent = "Draw box";
    canvas.classList.remove("drawing");
    save.disabled = !boxes.length;
    note.textContent =
      "Corrected on the left, original on the right. Downloads use the full correction.";
  };
  function update() {
    slider.value = corrected ? 100 : 0;
    slider.disabled = !boxes.length || drawing;
    paintPoster(canvas, image, boxes, board, corrected);
    canvas.classList.toggle("drawing", drawing);
    tabs.forEach((t, i) =>
      t.setAttribute("aria-pressed", String(i === Number(corrected))),
    );
    draw.textContent = drawing ? "Cancel drawing" : "Draw box";
    list.innerHTML = boxes
      .map(
        (box, i) =>
          `<div><section><small>${box.key.toUpperCase()}</small><br><del>${esc(box.raw || "Selected area")}</del> → <strong>${esc(replacement(board, box))}</strong></section><button aria-label="Remove ${box.key} box" data-remove="${i}">×</button></div>`,
      )
      .join("");
    note.textContent = drawing
      ? "Drag around the old text, including a small margin."
      : failed
        ? "OCR unavailable. Draw boxes around outdated details."
        : boxes.length
          ? "Remove an incorrect box with ×. Draw a box for any missed text."
          : "No replacements selected. Draw a box if OCR missed a detail.";
    save.disabled = !boxes.length || drawing;
  }
  list.onclick = (e) => {
    const b = e.target.closest("button");
    if (b) {
      boxes.splice(Number(b.dataset.remove), 1);
      update();
    }
  };
  tabs.forEach(
    (t, i) =>
      (t.onclick = () => {
        corrected = !!i;
        drawing = false;
        update();
      }),
  );
  draw.onclick = () => {
    drawing = !drawing;
    corrected = false;
    update();
  };
  function point(e) {
    const rect = canvas.getBoundingClientRect();
    return [
      Math.max(
        0,
        Math.min(
          canvas.width,
          Math.round(((e.clientX - rect.left) * canvas.width) / rect.width),
        ),
      ),
      Math.max(
        0,
        Math.min(
          canvas.height,
          Math.round(((e.clientY - rect.top) * canvas.height) / rect.height),
        ),
      ),
    ];
  }
  function rect(e) {
    const [a, b] = point(e);
    return {
      x: Math.min(a, start[0]),
      y: Math.min(b, start[1]),
      w: Math.abs(a - start[0]),
      h: Math.abs(b - start[1]),
      key: root.querySelector("select").value,
      raw: "",
    };
  }
  canvas.onpointerdown = (e) => {
    if (drawing) {
      start = point(e);
      canvas.setPointerCapture(e.pointerId);
    }
  };
  canvas.onpointermove = (e) => {
    if (start) paintPoster(canvas, image, [...boxes, rect(e)], board, false);
  };
  canvas.onpointercancel = () => {
    start = null;
    update();
  };
  canvas.onpointerup = (e) => {
    if (!start) return;
    const box = rect(e);
    start = null;
    if (box.w >= 10 && box.h >= 8) {
      boxes.push(box);
      drawing = false;
    }
    update();
  };
  save.onclick = async () => {
    corrected = true;
    update();
    save.disabled = true;
    try {
      const response = await fetch(endpoint());
      if (!response.ok) throw Error();
      const latest = await response.json();
      if (!root.isConnected || !modal.open) return;
      if (latest.id !== board.id || latest.revision !== board.revision) {
        modal.close();
        await sync();
        toast("Event changed. Reopen the poster to review the new details.");
        return;
      }
      const output = document.createElement("canvas");
      paintPoster(output, image, boxes, board, true);
      const link = document.createElement("a");
      link.download = "EventSync-" + board.id + "-corrected.png";
      link.href = output.toDataURL("image/png");
      link.click();
    } catch {
      note.textContent = "Could not confirm the latest decision. Please retry.";
    } finally {
      save.disabled = false;
    }
  };
  update();
  modal.scrollTop = 0;
}

function attachPosterDrag(surface, slider) {
  function move(e) {
    const rect = surface.getBoundingClientRect();
    slider.value = String(
      Math.round(((e.clientX - rect.left) * 100) / rect.width),
    );
    slider.dispatchEvent(new Event("input"));
  }
  surface.addEventListener("pointerdown", (e) => {
    if (slider.disabled || !e.isPrimary || e.button !== 0) return;
    surface.setPointerCapture(e.pointerId);
    move(e);
  });
  surface.addEventListener("pointermove", (e) => {
    if (!slider.disabled && surface.hasPointerCapture(e.pointerId)) move(e);
  });
}

// Export a separate canvas. Never overwrite the uploaded artwork or change a check.
async function packArtwork(board) {
  const check = board.checks[0];
  if (
    !board.posterFile ||
    !check ||
    check.manual ||
    checkSource(board, 0).missing.length
  )
    return null;
  const { image, lines, failed } = await artwork(board.id);
  if (failed || !lines.length) return null;
  const text = lines
    .map((l) => l.words.map((w) => w.text).join(" "))
    .join("\n");
  const read = normalizeEvidence(
    checkSamples(text, board).samples,
    board.approved,
  );
  if (!keys.every((k) => read[k] === board.cards[0][k])) return null;
  const boxes = regions(lines, board, image);
  if (
    !checkSource(board, 0).changed.every((k) =>
      boxes.some((box) => box.key === k),
    )
  )
    return null;
  const canvas = document.createElement("canvas");
  paintPoster(canvas, image, boxes, board, true);
  return canvas;
}
