import { create, change, read, close } from "./board.mjs";
import { expand } from "./history-codec.mjs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
assert(process.env.EVENTSYNC_SKIP_DOTENV === "1" && process.env.DATA_DIR);
try {
  if (process.argv[2]) {
    const saved = await read(process.argv[2]);
    const updated = await change(saved, { action: "late" });
    assert.deepEqual(updated.approved, saved.approved);
    assert.deepEqual(await read(saved.id), updated);
    assert.equal(
      new Set(updated.entries.map((e) => e.id)).size,
      updated.revision,
    );
    process.stdout.write(JSON.stringify(updated));
  } else {
    let board = await create();
    while (board.revision < 65)
      board = await change(board, {
        action: "approve",
        details: { ...board.approved, venue: "Hall " + board.revision },
      });
    board = await change(board, { action: "all" });
    const disk = JSON.parse(
      await readFile(
        join(process.env.DATA_DIR, ".blackboard", board.id, "state.json"),
      ),
    );
    const packed = disk.entries.filter((e) =>
      e.tags.includes("eventsync-archive-v1"),
    );
    assert.equal(packed.length, 2);
    assert.throws(() => expand([{ ...packed[0], content: "invalid" }]));
    assert.deepEqual(await read(board.id), board);
    await close();
    const updated = JSON.parse(
      execFileSync(process.execPath, ["archive_test.mjs", board.id]),
    );
    assert.deepEqual(updated.entries.slice(0, -1), board.entries);
    assert.deepEqual(updated.approved, board.approved);
    process.stdout.write(
      "PASS lossless compaction, multi-entry boundaries, malformed archive, cold append and unique IDs\n",
    );
  }
} finally {
  await close();
}
