import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import evidence from "../evidence.js";
const root = dirname(fileURLToPath(import.meta.url));
const cases = JSON.parse(await readFile(join(root, "inputs.json")));
assert.equal(cases.length, 50);
const data = await mkdtemp(join(tmpdir(), "es-comparison-"));
const env = {
  PATH: process.env.PATH,
  DATA_DIR: data,
  EVENTSYNC_SKIP_DOTENV: "1",
  NODE_ENV: "development",
  HOST: "127.0.0.1",
};
Object.assign(process.env, env);
process.chdir(dirname(root));
const { create, read, change, close } = await import("../board.mjs");
const now = () => performance.now();
const start = { venue: "North Lawn", date: "2026-10-24", time: "18:00" };
function check(text, board) {
  if (!board) return "no reference";
  const { samples } = evidence.checkSamples(text, board);
  const fields = evidence.normalizeEvidence(samples, board.approved);
  const { state, changed } = evidence.checkSource(
    { approved: board.approved, cards: [fields], checks: [{ samples }] },
    0,
  );
  return state === "Verified"
    ? "="
    : state === "Needs review"
      ? "?"
      : changed.map((k) => k[0]).join("");
}
const manual = (approved) => ({ approved, events: [{ details: approved }] });
const stats = (a) => {
  const b = [...a].sort((x, y) => x - y);
  return {
    n: b.length,
    median:
      (b[Math.floor((b.length - 1) / 2)] + b[Math.floor(b.length / 2)]) / 2,
    p95: b[Math.ceil(b.length * 0.95) - 1],
  };
};
const results = { recovery: [], timings: {}, growth: [] };
try {
  let main;
  for (const delta of [
    {},
    { venue: "Central Arena" },
    { date: "2026-10-25" },
    { time: "19:30" },
    { venue: "Central Arena", time: "20:00", date: "2026-10-27" },
  ]) {
    let board = await create(true);
    const approved = { ...start, ...delta };
    if (Object.keys(delta).length)
      board = await change(board, { action: "approve", details: approved });
    board = await change(board, { action: "all" });
    board = await change(board, { action: "late" });
    const t = now();
    const restored = JSON.parse(
      execFileSync(process.execPath, ["board.mjs", board.id], {
        env,
        timeout: 30000,
      }),
    );
    const ms = now() - t;
    assert.deepEqual(restored, board);
    assert.deepEqual(restored.approved, approved);
    assert.deepEqual(restored.cards[2], start);
    const text = "Venue: North Lawn\n24 October 2026\n6 PM";
    const row = {
      id: board.id,
      approved,
      late: restored.cards[2],
      coldMs: ms,
      irys: check(text, restored),
      stateless: check(text, manual(approved)),
      idOnlyStateless: check(text, null),
    };
    assert.equal(row.irys, row.stateless);
    assert.equal(
      row.irys,
      ["venue", "date", "time"]
        .filter((k) => approved[k] !== start[k])
        .map((k) => k[0])
        .join("") || "=",
    );
    results.recovery.push(row);
    if (delta.venue && !delta.date) main = restored;
  }
  const supplied = manual(main.approved);
  results.cases = cases.map(({ i, channel, text, expected }) => ({
    i,
    channel,
    expected,
    irys: check(text, main),
    stateless: check(text, supplied),
    staleReference: check(text, manual(start)),
  }));
  for (const k of ["irys", "stateless", "staleReference"])
    results[k] = results.cases.filter((r) => r[k] === r.expected).length;
  const timings = { cached: [], supplied: [], freshRead: [] };
  for (let n = 0; n < 24; n++) {
    for (const key of n % 2 ? ["cached", "supplied"] : ["supplied", "cached"]) {
      const t = now();
      for (const { text } of cases)
        check(text, key === "cached" ? main : supplied);
      if (n >= 4) timings[key].push((now() - t) / cases.length);
    }
  }
  for (let n = 0; n < 2; n++)
    for (const c of cases) {
      const t = now();
      const actual = check(c.text, await read(main.id));
      timings.freshRead.push(now() - t);
      assert.equal(actual, results.cases[c.i - 1].irys);
    }
  for (const [key, arr] of Object.entries(timings))
    results.timings[key] = stats(arr);
  results.samples = timings;
  for (const size of [7, 50, 150]) {
    while (main.entries.length < size)
      main = await change(main, { action: "late" });
    const a = [];
    for (let i = 0; i < 30; i++) {
      const t = now();
      const b = await read(main.id);
      a.push(now() - t);
      assert.deepEqual(b.approved, main.approved);
    }
    results.growth.push({
      entries: main.entries.length,
      bytes: Buffer.byteLength(JSON.stringify(main)),
      ...stats(a),
      samples: a,
    });
  }
  await writeFile(
    join(root, "comparison.json"),
    JSON.stringify(results, null, 2),
  );
  process.stdout.write(
    JSON.stringify([
      results.irys,
      results.stateless,
      results.staleReference,
      results.timings,
      results.growth.map(({ entries, bytes, median, p95 }) => ({
        entries,
        bytes,
        median,
        p95,
      })),
    ]),
  );
} finally {
  await close();
  await rm(data, { recursive: true, force: true });
}
