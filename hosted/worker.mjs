// One request per process keeps the official MCP's in-memory cache isolated.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { create, techSpark, newEvent, read, change, close } from "../board.mjs";
try {
  let raw = "";
  for await (const chunk of process.stdin.setEncoding("utf8")) raw += chunk;
  const { snapshot, cmd } = JSON.parse(raw);
  const dir = (id) => join(process.env.DATA_DIR, ".blackboard", id);
  const file = (id) => join(dir(id), "state.json");
  let board;
  if (snapshot) {
    await mkdir(dir(snapshot.id), { recursive: true });
    await writeFile(file(snapshot.id), JSON.stringify(snapshot));
    board = await read(snapshot.id);
    if (cmd) board = await change(board, cmd, "Organizer");
  } else if (cmd.action === "seed")
    board =
      cmd.mode === "tech"
        ? await techSpark()
        : await create(cmd.mode === "judge");
  else board = await newEvent(cmd, "Organizer");
  const state = JSON.parse(await readFile(file(board.id), "utf8"));
  process.stdout.write(JSON.stringify({ board, snapshot: state }));
} finally {
  await close();
}
