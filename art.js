let landscape;
function drawSky(ctx, w, h) {
  if (landscape) {
    ctx.drawImage(landscape, 0, 0);
    return;
  }
  landscape = document.createElement("canvas");
  landscape.width = w;
  landscape.height = h;
  const g = landscape.getContext("2d");
  let seed = 56;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sky = g.createLinearGradient(0, 0, 0, h);
  ["#181633", "#514397", "#9682e6", "#ffb49b", "#f69770"].forEach((color, i) =>
    sky.addColorStop(i / 4, color),
  );
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  const cx = 1290,
    cy = 196;
  const glow = g.createRadialGradient(cx, cy, 0, cx, cy, 371);
  glow.addColorStop(0, "#ffea85e0");
  glow.addColorStop(1, "#ff906000");
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 480; i++) {
    g.fillStyle = "rgba(255,255,255," + rand() + ")";
    g.fillRect(rand() * w, rand() * 181, 1 + rand() * 2, 1.6);
  }
  g.save();
  g.beginPath();
  g.arc(cx, cy, 132, 0, 7);
  g.clip();
  const sun = g.createLinearGradient(0, 64, 0, 280);
  sun.addColorStop(0, "#f6ffc5");
  sun.addColorStop(1, "#ffbd78");
  g.fillStyle = sun;
  g.fillRect(cx - 135, 60, 270, 100);
  for (let i = 0; i < 12; i++)
    g.fillRect(cx - 135, 161 + i * 14, 270, 13 - i * 0.85);
  g.restore();
  const colors = ["#675798", "#493c7a", "#302856", "#1b1a38", "#0e101c"];
  colors.forEach((color, j) => {
    const ridge = [0];
    for (let i = 1; i <= w; i++)
      ridge[i] = ridge[i - 1] * 0.967 + (rand() - 0.5) * 7;
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, h);
    for (let i = 0; i <= w; i++) {
      const y =
        137 +
        j * 33 +
        73 * Math.cos((i - cx) * 0.007 + j * 0.47) +
        23 * Math.sin(i * 0.021 + j * 3) +
        ridge[i] +
        rand() * 4;
      g.lineTo(i, y);
    }
    g.lineTo(w, h);
    g.fill();
  });
  const pixels = g.getImageData(0, 0, w, h);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = (rand() - 0.5) * 26;
    for (let k = 0; k < 3; k++) pixels.data[i + k] += grain;
  }
  g.putImageData(pixels, 0, 0);
  ctx.drawImage(landscape, 0, 0);
}
function paint() {
  document.querySelectorAll("canvas:not([data-painted])").forEach((c) => {
    c.dataset.painted = "true";
    const hero = c.parentElement.classList.contains("hero"),
      orange = c.parentElement.classList.contains("a0");
    const w = (c.width = hero ? 1800 : 1000),
      h = (c.height = 300),
      x = c.getContext("2d");
    if (hero) {
      drawSky(x, w, h);
      return;
    } else if (orange) {
      x.translate(827, 146);
      x.rotate(-0.38);
      x.scale(0.89, 1);
      for (let i = 0; i < 38; i++) {
        x.rotate(Math.PI / 19);
        x.beginPath();
        x.moveTo(-30, 0);
        x.lineTo(0, -(i % 2 ? 169 : 258));
        x.lineTo(24, 0);
        x.fill();
      }
    } else {
      x.translate(810, 160);
      x.rotate(-0.65);
      for (let j = 0; j < 170; j++) {
        let t = (j * Math.PI) / 85;
        x.beginPath();
        x.ellipse(
          140 * Math.cos(t),
          90 * Math.sin(t),
          98,
          48,
          t * 2,
          0,
          Math.PI * 2,
        );
        x.strokeStyle = "#251149";
        x.lineWidth = 2;
        x.stroke();
      }
    }
    const img = x.getImageData(0, 0, w, h);
    for (let i = 0; i < img.data.length; i += 4)
      if (Math.random() < 0.19) {
        img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.random() * 255;
        img.data[i + 3] = hero ? 20 : 61;
      }
    x.putImageData(img, 0, 0);
  });
}
