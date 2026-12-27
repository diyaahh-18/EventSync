import { mkdtemp, stat, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const dir = await mkdtemp(join(tmpdir(), "es-ledger-"));
process.env.DATA_DIR = dir;
process.env.EVENTSYNC_SKIP_DOTENV = "1";
const { create, change, read, close } = await import("../board.mjs");
const samples = [];
try {
  let b = await create(true);
  const writes = [];
  for (const size of [50, 150, 500]) {
    while (b.revision < size) {
      const start = performance.now();
      b = await change(
        b,
        b.revision % 5 === 0
          ? { action: "late" }
          : {
              action: "approve",
              details: { ...b.approved, venue: "Festival Hall " + b.revision },
            },
      );
      writes.push(performance.now() - start);
    }
    const reads = [];
    for (let n = 0; n < 20; n++) {
      const t = performance.now();
      const r = await read(b.id);
      reads.push(performance.now() - t);
      assert.deepEqual(r, b);
    }
    const recovered = JSON.parse(
      execFileSync(process.execPath, ["board.mjs", b.id], {
        maxBuffer: 8 * 1024 * 1024,
      }),
    );
    assert.deepEqual(recovered, b);
    const bytes = (await stat(join(dir, ".blackboard", b.id, "state.json")))
      .size;
    samples.push({
      size,
      bytes,
      reads,
      writes: writes.splice(0),
      recovered: true,
    });
    console.error(size, bytes);
  }
  process.stdout.write(JSON.stringify(samples));
} finally {
  await close();
  await rm(dir, { recursive: true, force: true });
}
