// Local comparison. No model fitting or remote services in this file.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import evidence from "../evidence.js";
import model from "../venue-ai.js";
import "../venue-weights.js";
const data = await mkdtemp(join(tmpdir(), "context-"));
process.env.DATA_DIR = data;
process.env.EVENTSYNC_SKIP_DOTENV = "1";
const { create, change, close } = await import("../board.mjs");
const evaluate = (board, text) =>
  model.compare(text, board, evidence.findFields(text, board));
const cases = [
  ["Rain update! We moved from A to B for tonight's show.", "B"],
  ["The team switched from B to A this morning.", "A"],
  ["Our meet moved to A from B last night.", "A"],
  ["The keynote shifted to B from A yesterday.", "B"],
  ["Please use B instead of A today.", "B"],
  ["Join us at A rather than B tonight.", "A"],
  ["Old venue: A. Final venue: B.", "B"],
  ["New venue: A. Previously at B.", "A"],
  ["Don't go to A. Head to B.", "B"],
  ["B is closed. A is confirmed.", "A"],
  ["Doors open at B, not A.", "B"],
  ["Skip B. Meet at A for registration.", "A"],
  ["A is no longer available. Please report to B.", "B"],
  ["Forget A. Everyone should gather in B.", "B"],
  ["No longer at B. We are now at A.", "A"],
  ["B is the backup. We are staying at A.", "A"],
  ["A or B?", "?"],
  ["A and B", "?"],
  ["Choose either B or A.", "?"],
  ["Venue pending. Could move from B to A.", "?"],
  ["If it rains, we move from A to B.", "?"],
  ["A for breakfast. B for dinner.", "?"],
  ["A and B are both confirmed.", "?"],
  ["We might shift from B to A.", "?"],
];
try {
  const boards = [];
  for (const reversal of [false, true]) {
    let b = await create(true);
    for (const venue of reversal
      ? ["Central Arena", "North Lawn"]
      : ["Central Arena"]) {
      b = await change(b, {
        action: "approve",
        details: { ...b.approved, venue },
      });
    }
    b = await change(b, { action: "all" });
    b = await change(b, { action: "late" });
    const recovered = JSON.parse(
      execFileSync(process.execPath, ["board.mjs", b.id], { timeout: 30000 }),
    );
    assert.deepEqual(recovered, b);
    boards.push(recovered);
  }
  const text =
    "Rain update! We moved from North Lawn to Central Arena for tonight's show.";
  const histories = boards.map((b) => {
    const decision = evaluate(b, text);
    return {
      board: b.id,
      decision,
      late: b.cards[2].venue,
      lastEntry: b.entries.at(-1).id,
      verifiedFullRecovery: true,
    };
  });
  assert.deepEqual(
    histories.map((h) => h.decision.status),
    ["consistent", "conflict"],
  );
  assert.equal(histories[0].decision.choice, histories[1].decision.choice);
  const names = { A: "North Lawn", B: "Central Arena" };
  const rows = cases.map(([template, key]) => {
    const text = template.replace(/\b[AB]\b/g, (c) => names[c]);
    const hits = evidence.findFields(text, boards[0]);
    const suggestion = evaluate(boards[0], text)?.choice ?? null;
    const expected = names[key] ?? null;
    return {
      text,
      expected,
      suggestion,
      correct: suggestion === expected,
      mentions: hits.filter((h) => h.key === "venue").length,
    };
  });
  const metrics = {
    correct: rows.filter((r) => r.correct).length,
    total: rows.length,
    correctDirectional: rows.filter((r) => r.correct && r.expected).length,
    wrongDirection: rows.filter((r) => r.expected && r.suggestion && !r.correct)
      .length,
    deferredDirectional: rows.filter((r) => r.expected && !r.suggestion).length,
    deferredAmbiguous: rows.filter((r) => !r.expected && !r.suggestion).length,
  };
  const report = { synthetic: true, text, histories, metrics, rows };
  await writeFile(
    new URL("context.json", import.meta.url),
    JSON.stringify(report, null, 2),
  );
  process.stdout.write(JSON.stringify(metrics));
} finally {
  await close();
  await rm(data, { recursive: true, force: true });
}
