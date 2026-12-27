import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { open, mkdir, mkdtemp, rename, rm, readdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { pipeline } from "node:stream/promises";
import { join, resolve, dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { data } from "./config.mjs";

const directory = process.env.BACKUP_DIR;
const files = [
  ".board",
  ".board.accounts",
  ".board.events",
  ".board.tech",
  ".board.posters",
  ".blackboard",
];
const keep = Number(process.env.BACKUP_KEEP || 14);
function key() {
  if (!/^[a-f0-9]{64}$/i.test(process.env.BACKUP_KEY || ""))
    throw Error("Configure a 32-byte hex BACKUP_KEY");
  return Buffer.from(process.env.BACKUP_KEY, "hex");
}
async function completed(child) {
  const [code] = await once(child, "exit");
  if (code !== 0) throw Error("Archive operation failed");
}
export async function backup() {
  const secret = key();
  if (!directory || !Number.isInteger(keep) || keep < 1 || keep > 365)
    throw Error("Invalid backup configuration");
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secret, iv);
  const dest = join(directory, "eventsync-" + Date.now() + ".es1");
  const tmp = dest + ".part";
  const sources = files.filter((f) => existsSync(join(data, f)));
  if (!sources.includes(".board") || !sources.includes(".blackboard"))
    throw Error("Incomplete data");
  const tar = spawn("tar", ["-czf", "-", "--", ...sources], {
    cwd: data,
    stdio: ["ignore", "pipe", "ignore"],
  });
  try {
    await Promise.all([
      completed(tar),
      pipeline(
        tar.stdout,
        cipher,
        createWriteStream(tmp, { flags: "wx", mode: 0o600, start: 28 }),
      ),
    ]);
    const handle = await open(tmp, "r+");
    try {
      await handle.writeFile(Buffer.concat([iv, cipher.getAuthTag()]));
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(tmp, dest);
    const old = (await readdir(directory))
      .filter((f) => /^eventsync-\d{13}\.es1$/.test(f))
      .sort()
      .reverse()
      .slice(keep);
    for (const name of old) await rm(join(directory, name));
    return dest;
  } finally {
    await rm(tmp, { force: true });
  }
}
export async function restore(file, destination) {
  const dest = resolve(destination);
  if (existsSync(dest)) throw Error("Restore into a new directory");
  const handle = await open(file, "r");
  const header = Buffer.alloc(28);
  try {
    if ((await handle.read(header)).bytesRead !== 28)
      throw Error("Truncated backup");
  } finally {
    await handle.close();
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key(),
    header.subarray(0, 12),
  );
  decipher.setAuthTag(header.subarray(12));
  const staging = await mkdtemp(join(dirname(dest), ".restore-"));
  try {
    const archive = join(staging, "restore.tgz");
    await pipeline(
      createReadStream(file, { start: 28 }),
      decipher,
      createWriteStream(archive, { mode: 0o600, flags: "wx" }),
    );
    const output = join(staging, "verified");
    await mkdir(output, { mode: 0o700 });
    await completed(
      spawn("tar", ["-xzf", archive, "--no-same-owner", "-C", output], {
        stdio: "ignore",
      }),
    );
    if (existsSync(dest)) throw Error("Destination exists");
    await rename(output, dest);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}
// Only POST handlers mutate durable state. Wait for in-flight mutations to settle before reading files.
export function schedule(report) {
  let pending = 0,
    task,
    paused = false;
  if (directory) {
    key();
    if (!Number.isInteger(keep) || keep < 1 || keep > 365)
      throw Error("Invalid BACKUP_KEEP");
    const run = () => {
      if (task) return;
      paused = true;
      task = (async () => {
        while (pending) await new Promise((resolve) => setTimeout(resolve, 50));
        await backup();
      })()
        .then(
          () => report("backup_ok"),
          () => report("backup_failed"),
        )
        .finally(() => {
          paused = false;
          task = null;
        });
    };
    const initial = setTimeout(run, 30000);
    initial.unref();
    setInterval(run, 86400000).unref();
  }
  return {
    enter() {
      if (paused) return false;
      pending++;
      return true;
    },
    leave() {
      pending--;
    },
    async finish() {
      await task;
    },
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (process.argv[2] !== "restore" || process.argv.length !== 5)
    throw Error("Usage: node backups.mjs restore <file> <new directory>");
  await restore(process.argv[3], process.argv[4]);
}
