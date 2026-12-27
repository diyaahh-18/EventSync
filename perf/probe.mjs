// Test-only timing from Node HTTP dispatch through response finish.
// No cookies, body content, IDs, URLs with queries or network addresses saved.
import { subscribe } from "node:diagnostics_channel";
import { writeFileSync } from "node:fs";
const rows = [];
subscribe("http.server.request.start", ({ request, response }) => {
  if (
    request.method !== "GET" ||
    !["/", "/api", "/api/live/pulse"].includes(request.url)
  )
    return;
  const t = performance.now();
  response.once("finish", () => {
    rows.push({
      path: request.url,
      status: response.statusCode,
      ms: performance.now() - t,
    });
  });
});
process.on("exit", () => {
  if (rows.length)
    writeFileSync(
      new URL("./dispatch.json", import.meta.url),
      JSON.stringify(rows),
    );
});
