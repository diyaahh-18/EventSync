// Local maintenance is serialized with the official server in its own process.
// Never edit a file behind the MCP server's in-memory cache.
import { blackboards, saveState } from "@iqidis/blackboard-mcp/dist/store.js";
import { compact } from "./history-codec.mjs";
import "@iqidis/blackboard-mcp";
process.on("message", ({ id, seq }) => {
  let ok = false;
  try {
    const current = blackboards.get(id);
    const next = compact(current);
    if (next) {
      saveState(next);
      blackboards.set(id, next);
    }
    ok = true;
  } catch {
    // The original write is already durable. Continue serving unpacked records.
    process.stderr.write('{"event":"archive_failed"}\n');
  }
  process.send({ seq, ok });
});
process.on("disconnect", () => process.exit(0));
