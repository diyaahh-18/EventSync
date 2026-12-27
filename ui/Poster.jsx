import React, { useRef, useEffect } from "react";
import { val } from "./shared";
export function draw(canvas, b) {
  canvas.width = canvas.height = 1080;
  const g = canvas.getContext("2d");
  g.fillStyle = "#161618";
  g.fillRect(0, 0, 1080, 1080);
  const text = (str, x, y, size, weight = 650, width = 973, mono = false) => {
    g.fillStyle = "#fafafa";
    g.font =
      weight + " " + size + "px " + (mono ? "Jet" : "Inter") + ",sans-serif";
    g.letterSpacing = (mono ? 0 : -size * 0.065) + "px";
    g.fillText(str, x, y, width);
  };
  const name = b.profile.name,
    cut = name.indexOf(" ");
  text(name.split(" ")[0], 55, 175, 158);
  text(cut < 0 ? "LIVE" : name.slice(cut + 1), 55, 310, 143);
  g.save();
  // Contour lines are drawn directly into the downloadable print asset.
  for (let j = 0; j < 60; j++) {
    g.beginPath();
    for (let i = -10; i < 1090; i += 3) {
      const x = i / 1080,
        t = j / 60;
      const y =
        492 +
        338 * t -
        165 *
          Math.sin(4.3 * x + 2.9 * t - 2.45) *
          Math.exp(-(((x - 0.65) / 0.34) ** 2)) -
        55 * Math.sin(x * 9 + t * 2.1);
      g.lineTo(i, y);
    }
    g.strokeStyle = "#fafafa";
    g.lineWidth = 2.35;
    g.stroke();
  }
  g.restore();
  g.fillStyle = "#161618";
  g.fillRect(0, 889, 1080, 191);
  g.fillStyle = "#aaa";
  g.fillRect(55, 897, 970, 2);
  text(
    val(b.approved, "date").toUpperCase() + "   /   " + val(b.approved, "time"),
    56,
    963,
    37,
    500,
    967,
    true,
  );
  text(b.approved.venue, 55, 1032, 53, 600);
}
export default function Poster({ b }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    draw(el, b);
    document.fonts.ready.then(() => {
      if (el.isConnected) draw(el, b);
    });
  }, [b]);
  return (
    <canvas
      ref={ref}
      className="poster"
      width="1080"
      height="1080"
      role="img"
      aria-label={b.profile.name + " corrected poster"}
    />
  );
}
