import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { boardId } from "../schemas.mjs";
export async function openBoard(snapshot, cmd) {
  if (snapshot) boardId.parse(snapshot.id);
  const data = await mkdtemp(join(tmpdir(), "es-mcp-"));
  try {
    const output = await new Promise((resolve, reject) => {
      const child = execFile(
        process.execPath,
        [join(process.cwd(), "hosted/worker.mjs")],
        {
          timeout: 18000,
          maxBuffer: 6 * 1024 * 1024,
          env: {
            PATH: process.env.PATH,
            HOME: data,
            EVENTSYNC_SKIP_DOTENV: "1",
            DATA_DIR: data,
          },
        },
        (err, stdout) => (err ? reject(err) : resolve(stdout)),
      );
      child.stdin.on("error", reject);
      child.stdin.end(JSON.stringify({ snapshot, cmd }));
    });
    return JSON.parse(output);
  } finally {
    await rm(data, { recursive: true, force: true });
  }
}
