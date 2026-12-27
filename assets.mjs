const files = {
  "/welcome.css": "welcome.css",
  "/welcome.js": "welcome.js",
  "/fraunces.woff2":
    "node_modules/@fontsource-variable/fraunces/files/fraunces-latin-full-normal.woff2",
  "/guest.css": "guest.css",
  "/verify-invite.js": "verify-invite.js",
  "/pilot": "pilot.html",
  "/pilot.css": "pilot.css",
  "/pilot.js": "pilot.js",
  "/study.pdf": "study.pdf",
  "/demo.mp4": "demo.mp4",
  "/studio.js": "dist/studio.js",
  "/studio.css": "dist/studio.css",
  "/mono.woff2":
    "node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2",
  "/zip.js": "node_modules/fflate/umd/index.js",
  "/inter.woff2":
    "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  "/space.woff2":
    "node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2",
  "/eventsync.svg": "eventsync.svg",
  "/scanner.js": "scanner.js",
  "/ocr/engine.js": "node_modules/tesseract.js/dist/tesseract.min.js",
  "/ocr/worker.js": "node_modules/tesseract.js/dist/worker.min.js",
  "/ocr/tesseract-core-lstm.wasm.js":
    "node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js",
  "/ocr/tesseract-core-simd-lstm.wasm.js":
    "node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
  "/ocr/eng.traineddata.gz":
    "node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
  "/share.webp": "share.webp",
  "/app.js": "app.js",
  "/style.css": "style.css",
};
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
for (const name of [
  "evidence",
  "venue-ai",
  "venue-weights",
  "venue-view",
  "channels",
  "attend",
  "live",
  "focus",
  "account",
  "events",
  "poster",
  "corrections",
  "auth",
  "monitor",
  "art",
  "judge",
  "proof",
  "exports",
])
  files["/" + name + ".js"] = name + ".js";
const assets = new Map();
export async function serve(path, req, res) {
  if (!Object.hasOwn(files, path)) return false;
  if (!assets.has(path))
    assets.set(
      path,
      readFile(files[path]).then((data) => ({
        data,
        tag: '"' + createHash("sha256").update(data).digest("hex") + '"',
      })),
    );
  const { tag, data } = await assets.get(path);
  res.setHeader("ETag", tag);
  res.setHeader(
    "Cache-Control",
    path.startsWith("/ocr/") ? "private, max-age=86400" : "private, no-cache",
  );
  res.setHeader(
    "Content-Type",
    path === "/pilot"
      ? "text/html; charset=utf-8"
      : path === "/study.pdf"
        ? "application/pdf"
        : path.endsWith(".mp4")
          ? "video/mp4"
          : path.endsWith(".woff2")
            ? "font/woff2"
            : path.endsWith(".svg")
              ? "image/svg+xml"
              : path.endsWith(".gz")
                ? "application/octet-stream"
                : path.endsWith(".webp")
                  ? "image/webp"
                  : path.endsWith(".css")
                    ? "text/css"
                    : "text/javascript",
  );
  if (req.headers["if-none-match"] === tag) res.writeHead(304).end();
  else res.end(data);
  return true;
}
