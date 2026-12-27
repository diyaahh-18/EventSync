async function copyLocal(button, text) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Copied ✓";
  } catch {
    const area = document.createElement("textarea");
    area.readOnly = true;
    area.value = text;
    area.rows = 5;
    area.style.width = "100%";
    button.replaceWith(area);
    area.focus();
    area.select();
  }
}
function posterCanvas(a, { includeContact = true } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const x = canvas.getContext("2d");
  const ink = "#121110",
    orange = "#ff6035";
  x.fillStyle = orange;
  x.fillRect(0, 0, 1080, 1350);
  x.fillStyle = ink;
  function write(t, y, size, w = 950, weight = 900) {
    x.font = weight + " " + size + "px Arial";
    x.fillText(t, 64, y, w);
  }
  write(s.profile.organizer.toUpperCase() + "   /   PRESENTS", 94, 32);
  x.fillRect(64, 130, 952, 4);
  const title = s.profile.name.toUpperCase();
  const center = Math.floor(title.length / 2);
  const split = title.includes(" ")
    ? title
        .split("")
        .reduce(
          (best, c, i) =>
            c === " " && Math.abs(i - center) < Math.abs(best - center)
              ? i
              : best,
          -100,
        )
    : title.length > 11
      ? center
      : title.length;
  write(title.slice(0, split), 385, 225);
  write(title.slice(split).trim(), 590, 185);
  x.save();
  x.translate(825, 720);
  x.beginPath();
  for (let j = 0; j < 66; j++) {
    const r = j % 2 ? 71 : 184,
      t = (j * Math.PI) / 33;
    x.lineTo(Math.cos(t) * r, Math.sin(t) * r);
  }
  x.closePath();
  x.fill();
  x.restore();
  write(
    (includeContact && s.profile.contact) || "EVENT INVITATION",
    813,
    29,
    555,
  );
  x.fillRect(0, 916, 1080, 434);
  x.fillStyle = "#c3ceff";
  write("VENUE", 989, 28);
  x.fillStyle = "white";
  const venue = a.venue;
  x.font = "bold 60px Arial";
  if (x.measureText(venue).width > 945) {
    const mid = Math.floor(venue.length / 2);
    const split = venue.indexOf(" ", mid - 6);
    const at = split < 1 || split > mid + 8 ? mid : split;
    write(venue.slice(0, at), 1048, 51);
    write(venue.slice(at).trim(), 1104, 51);
  } else write(venue, 1073, 60);
  write(fmt(a, "date") + "    /    " + fmt(a, "time"), 1198, 62);
  x.fillStyle = orange;
  x.fillRect(64, 1248, 952, 3);
  write("EVENTSYNC     /     " + eventLabel().toUpperCase(), 1307, 25);
  return canvas;
}
function downloadPoster(a) {
  const canvas = posterCanvas(a);
  const link = document.createElement("a");
  link.href = canvas.toDataURL("image/png");
  link.download = "EventSync-" + eventLabel().replace(" ", "-") + ".png";
  link.click();
}
