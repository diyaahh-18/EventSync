import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { create, change, close } from "./board.mjs";
try {
  let s = await create();
  const details = { venue: "South Hall", date: "2026-11-11", time: "19:30" };
  s = await change(s, { action: "approve", details });
  const recover = () =>
    JSON.parse(execFileSync(process.execPath, ["board.mjs", s.id]));
  assert.deepEqual(recover(), s);
  s = await change(s, { action: "fix", index: 2 });
  assert.deepEqual(s.cards[2], details);
  s = await change(s, { action: "late" });
  const fresh = recover();
  assert.deepEqual(fresh.cards[2], s.events[0].details);
  assert.deepEqual(fresh.approved, details);
  process.stdout.write(
    "PASS: ID-only recovery, correction and stale arrival\n",
  );
} finally {
  await close();
}
