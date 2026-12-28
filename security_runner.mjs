// Each child has disposable storage and cannot inherit deployment credentials.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
const tests = ["production_test.mjs", "launch_test.mjs", "hosted/test.mjs"];
if (process.argv.includes("--all"))
  tests.unshift("test.mjs", "archive_test.mjs");
const root = await mkdtemp(join(tmpdir(), "eventsync-checks-"));
try {
  for (const file of tests) {
    const env = {
      PATH: process.env.PATH,
      HOME: root,
      TMPDIR: root,
      DATA_DIR: join(root, file + "-data"),
      NODE_ENV: "development",
      EVENTSYNC_SKIP_DOTENV: "1",
    };
    const result = spawnSync(process.execPath, [file], {
      env,
      stdio: "inherit",
    });
    if (result.error) throw result.error;
    if (result.status !== 0) throw Error(file + " failed");
  }
} finally {
  await rm(root, { recursive: true, force: true });
}
