import evidence from "../evidence.js";
import { readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const rows = JSON.parse(readFileSync("inputs.json"));
const result = JSON.parse(readFileSync("comparison.json"));
const approved = result.recovery[1].approved;
const events = [
  { details: result.recovery[0].approved },
  { details: approved },
];
const control = rows.map(({ i, text, expected }) => {
  const { samples } = evidence.checkSamples(text, { approved, events });
  const fields = evidence.normalizeEvidence(samples, approved);
  const { state, changed } = evidence.checkSource(
    { approved, cards: [fields], checks: [{ samples }] },
    0,
  );
  const actual =
    state === "Verified"
      ? "="
      : state === "Needs review"
        ? "?"
        : changed.map((k) => k[0]).join("");
  assert.equal(actual, result.cases[i - 1].irys);
  return { i, expected, actual };
});
writeFileSync("control.json", JSON.stringify(control, null, 2));
