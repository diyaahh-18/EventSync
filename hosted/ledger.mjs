import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import { isDeepStrictEqual, promisify } from "node:util";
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

// Rehydrate the saved MCP file first. The second reader gets only its board ID.
export async function prove(snapshot) {
  const id = boardId.parse(snapshot.id);
  const start = Date.now();
  const { board } = await openBoard(snapshot, null);
  const data = await mkdtemp(join(tmpdir(), "es-proof-"));
  try {
    const dir = join(data, ".blackboard", id);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "state.json"), JSON.stringify(snapshot));
    const child = promisify(execFile)(
      process.execPath,
      [join(process.cwd(), "board.mjs"), id],
      {
        timeout: 12000,
        maxBuffer: 6 * 1024 * 1024,
        env: {
          PATH: process.env.PATH,
          HOME: data,
          EVENTSYNC_SKIP_DOTENV: "1",
          DATA_DIR: data,
        },
      },
    );
    const recovered = JSON.parse((await child).stdout);
    const latest = (kinds) =>
      board.entries[board.events.findLastIndex((e) => kinds.includes(e.kind))]
        ?.id ?? null;
    return {
      id,
      match: isDeepStrictEqual(board, recovered),
      approved: recovered.approved,
      count: recovered.entries.length,
      pid: child.child.pid,
      elapsed: Date.now() - start,
      approvalEntry: latest(["original", "approval"]),
      latestEvidence: latest(["evidence", "arrival"]),
    };
  } finally {
    await rm(data, { recursive: true, force: true });
  }
}
