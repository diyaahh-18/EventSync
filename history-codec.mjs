import { gzipSync, gunzipSync } from "node:zlib";
import { isDeepStrictEqual } from "node:util";
import { entryDict } from "@iqidis/blackboard-mcp/dist/logic.js";
const tag = "eventsync-archive-v1";
export const blockSize = 32;
function unpack(entry) {
  const bytes = Buffer.from(entry.content, "base64");
  const entries = JSON.parse(
    gunzipSync(bytes, { maxOutputLength: 4 * 1024 * 1024 }),
  );
  if (entries.length !== blockSize || entries[0].id !== entry.id)
    throw Error("Invalid archive");
  return entries;
}
export function expand(entries) {
  return entries.flatMap((e) =>
    e.tags.includes(tag) ? unpack(e).map(entryDict) : [e],
  );
}
// Preserve the original entry and newest records, including the highest entry
// ID used by the official store to restore its counter after a restart.
export function compact(board) {
  const entries = board.entries.slice();
  let first = 1;
  while (entries[first]?.tags.includes(tag)) first++;
  let changed = false;
  while (entries.length - first >= blockSize + 1) {
    const batch = entries.slice(first, first + blockSize);
    if (
      batch.some(
        (e) =>
          e.status !== "active" ||
          e.tags.length !== 1 ||
          JSON.parse(e.content).kind !== e.tags[0],
      )
    )
      throw Error("Unexpected entry");
    const archive = {
      ...batch[0],
      label: "EventSync history · 32 records",
      tags: [tag],
      content: gzipSync(JSON.stringify(batch)).toString("base64"),
    };
    if (!isDeepStrictEqual(batch, unpack(archive)))
      throw Error("Archive mismatch");
    entries.splice(first++, blockSize, archive);
    changed = true;
  }
  return changed ? { ...board, entries } : null;
}
