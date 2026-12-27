import { appendFile } from "node:fs/promises";
process.on("uncaughtException", async (error) => {
  const record = JSON.stringify({
    time: new Date().toISOString(),
    event: "fatal",
    type: error.name,
    code: error.code,
    source: error.stack
      ?.split("\n")
      .find((line) => line.trim().startsWith("at "))
      ?.trim(),
  });
  process.stderr.write(record + "\n");
  await appendFile("startup.log", record + "\n", { mode: 0o600 }).catch(
    () => {},
  );
  process.exit(1);
});
await import("./server.mjs");
