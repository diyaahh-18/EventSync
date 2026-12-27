import { fork } from "node:child_process";
import {
  ReadBuffer,
  serializeMessage,
} from "@modelcontextprotocol/sdk/shared/stdio.js";
import { getDefaultEnvironment } from "@modelcontextprotocol/sdk/client/stdio.js";
import { data } from "./config.mjs";
// Standard MCP stdio, with a process-private IPC channel for maintenance.
// No maintenance method is exposed over HTTP or MCP.
export class LedgerTransport {
  pending = new Map();
  seq = 0;
  async start() {
    const child = (this.child = fork(
      new URL("./ledger-host.mjs", import.meta.url),
      [],
      {
        execArgv: [],
        stdio: ["pipe", "pipe", "inherit", "ipc"],
        env: {
          ...getDefaultEnvironment(),
          BLACKBOARD_MCP_OUTPUT: "json",
          CLAUDE_PROJECT_DIR: data,
        },
      },
    ));
    const buffer = new ReadBuffer();
    child.stdout.on("data", (chunk) => {
      try {
        buffer.append(chunk);
        let message;
        while ((message = buffer.readMessage()) !== null)
          this.onmessage?.(message);
      } catch (e) {
        this.onerror?.(e);
      }
    });
    child.on("message", ({ seq, ok }) => this.pending.get(seq)?.(ok));
    child.on("error", (e) => this.onerror?.(e));
    child.stdin.on("error", (e) => this.onerror?.(e));
    child.once("close", () => {
      for (const resolve of this.pending.values()) resolve(false);
      this.onclose?.();
    });
  }
  send(message) {
    return new Promise((resolve, reject) =>
      this.child.stdin.write(serializeMessage(message), (e) =>
        e ? reject(e) : resolve(),
      ),
    );
  }
  pack(id) {
    const seq = ++this.seq;
    return new Promise((resolve) => {
      const timer = setTimeout(() => finish(false), 5000);
      const finish = (ok) => {
        clearTimeout(timer);
        this.pending.delete(seq);
        resolve(ok);
      };
      this.pending.set(seq, finish);
      this.child.send({ seq, id }, (e) => {
        if (e) finish(false);
      });
    });
  }
  async close() {
    if (this.child.connected) this.child.disconnect();
  }
}
