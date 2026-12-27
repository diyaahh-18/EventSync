import evidence from "./evidence.js";
import { randomBytes } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { LedgerTransport } from "./ledger-transport.mjs";
import { expand, blockSize } from "./history-codec.mjs";
import {
  details as fields,
  samples,
  boardId,
  profile as parseProfile,
} from "./security.mjs";
const client = new Client({ name: "eventsync", version: "1" });
const transport = new LedgerTransport();
await client.connect(transport);
async function call(name, args) {
  const r = await client.callTool({ name, arguments: args });
  const data = JSON.parse(r.content[0].text);
  if (data.error || r.isError) throw Error(data.error || "MCP error");
  return data;
}
export const close = () => client.close();
export async function read(id) {
  boardId.parse(id);
  const { entries } = await call("bb_get_state", {
    blackboard_id: id,
    max_entries: 100000,
  });
  return restore(id, expand(entries));
}
function restore(id, entries) {
  const events = entries.map((e) => JSON.parse(e.content));
  let profile = {
      name: "Pulse Fest ’26",
      organizer: "Westbridge College",
      description: "",
      contact: "",
    },
    archived = false;
  let approved;
  for (const e of events) {
    if (e.kind === "evidence") {
      samples.parse(e.samples);
      fields.partial().parse(e.details);
      if (e.asset && !/^[0-9a-f]{64}$/.test(e.asset))
        throw Error("Invalid poster reference");
    } else fields.parse(e.details);
    if (
      ![
        "original",
        "approval",
        "arrival",
        "evidence",
        "correction",
        "sharing",
        "archive",
        "restore",
      ].includes(e.kind) ||
      typeof e.source !== "string"
    )
      throw Error("Invalid event");
    if (
      ["arrival", "correction", "evidence"].includes(e.kind) &&
      ![0, 1, 2, 3].includes(e.index)
    )
      throw Error("Invalid channel");
    if (e.profile) profile = parseProfile.parse(e.profile);
    if (e.kind === "archive" || e.kind === "restore")
      archived = e.kind === "archive";
    if (e.kind === "approval") approved = e.details;
    if (e.kind === "original") approved = e.details;
  }
  if (!approved) throw Error("Missing approval");
  return {
    id,
    profile,
    archived,
    entries,
    events,
    ...evidence.channelState(events, approved),
    approved,
    revision: events.length,
  };
}
async function append(target, ...events) {
  const id = typeof target === "string" ? target : target.id;
  const { created_entries: added } = await call("bb_add_entries", {
    blackboard_id: id,
    entries: events.map((e) => ({
      label: e.source,
      content: JSON.stringify({ ...e, at: Date.now() }),
      tags: [e.kind],
    })),
  });
  if (typeof target === "string") return read(id);
  const next = restore(id, target.entries.concat(added));
  if (
    next.revision >= blockSize + 2 &&
    (next.revision - 2) % blockSize < added.length
  ) {
    if (!(await transport.pack(id)))
      process.stderr.write('{"event":"history_maintenance_deferred"}\n');
  }
  return next;
}
export async function create(judge = false) {
  const { blackboard_id: id } = await call("bb_create", {
    task: "EventSync • Pulse Fest 2026 • Synthetic demo",
  });
  const details = { venue: "North Lawn", date: "2026-10-24", time: "18:00" };
  if (judge)
    return append(id, {
      kind: "original",
      source: "Festival committee brief",
      details,
    });
  const current = { ...details, venue: "Central Arena" };
  return append(
    id,
    { kind: "original", source: "Festival committee brief", details },
    {
      kind: "approval",
      source: "Organizer panel",
      details: current,
    },
    ...[1, 3].map((index) => ({
      kind: "correction",
      index,
      source: "Campus media team",
      details: current,
    })),
  );
}
export async function techSpark() {
  const { blackboard_id: id } = await call("bb_create", {
    task: "EventSync • TechSpark Summit 2026 • Synthetic demo",
  });
  const profile = {
    name: "TechSpark Summit 2026",
    organizer: "TechSpark",
    description: "",
    contact: "",
  };
  const details = { venue: "Room 102", date: "2026-10-24", time: "17:00" };
  const approved = {
    ...details,
    venue: "Main Auditorium, Block B",
    time: "18:00",
  };
  return append(
    id,
    { kind: "original", profile, source: "Planning brief", details },
    {
      kind: "approval",
      source: "Logistics team",
      reason: "Larger venue for registered teams",
      details: { ...details, venue: approved.venue },
    },
    {
      kind: "approval",
      source: "Event lead",
      reason: "Extended setup window",
      details: approved,
    },
    ...[
      { ...approved, venue: details.venue },
      approved,
      { ...approved, time: details.time },
      approved,
    ].map((copy, index) => ({
      kind: "arrival",
      source: "Synthetic channel scan",
      index,
      details: copy,
    })),
  );
}
function checked(index, fragments, approved, actor, asset) {
  return {
    kind: "evidence",
    source: ["Poster OCR", "Website text", "WhatsApp text", "Email text"][
      index
    ],
    actor,
    index,
    samples: fragments,
    details: fields
      .partial()
      .parse(evidence.normalizeEvidence(fragments, approved)),
    ...(asset ? { asset } : {}),
  };
}
export async function newEvent({ profile, details, poster, samples }, actor) {
  const { blackboard_id: id } = await call("bb_create", {
    task: "EventSync • " + profile.name + " • Synthetic event",
  });
  return append(
    id,
    {
      kind: "original",
      source: "Organizer setup",
      actor,
      hasPoster: Boolean(poster),
      profile,
      details,
    },
    ...(poster ? [checked(0, samples || {}, details, actor)] : []),
  );
}
export async function change(
  s,
  { action, index, details: d, profile, reason, samples, asset },
  actor = "Demo organizer",
) {
  if (action === "check")
    return append(s, checked(index, samples, s.approved, actor, asset));
  if (action === "share" || action === "unshare")
    return append(s, {
      kind: "sharing",
      source: action === "share" ? "Live link enabled" : "Live link revoked",
      actor,
      link: action === "share" ? randomBytes(24).toString("hex") : null,
      details: s.approved,
    });
  if (action === "manage")
    return append(s, {
      kind: "approval",
      source: "Organizer panel",
      actor,
      reason,
      profile,
      details: d,
    });
  if (action === "copy")
    return append(s, {
      kind: "arrival",
      source: "Manual channel entry",
      index,
      details: d,
    });
  if (["archive", "restore"].includes(action))
    return append(s, {
      kind: action,
      source: "Organizer panel",
      actor,
      reason,
      details: s.approved,
    });

  if (action === "all") {
    const changes = s.cards.flatMap((card, index) =>
      Object.keys(s.approved).some((k) => card[k] !== s.approved[k])
        ? [
            {
              kind: "correction",
              source: "Fix all",
              index,
              details: s.approved,
            },
          ]
        : [],
    );
    return changes.length ? append(s, ...changes) : s;
  }
  if (action === "late")
    return append(s, {
      kind: "arrival",
      source: "Archived WhatsApp invite",
      index: 2,
      details: s.events[0].details,
    });
  if (action === "fix" && [0, 1, 2, 3].includes(index))
    return append(s, {
      kind: "correction",
      index,
      source: "Local preview editor",
      details: s.approved,
    });
  if (action === "approve")
    return append(s, {
      kind: "approval",
      source: "Organizer panel",
      actor,
      reason,
      details: fields.parse(d),
    });
  throw Error("Invalid change");
}
if (process.argv[1].endsWith("/board.mjs")) {
  try {
    process.stdout.write(JSON.stringify(await read(process.argv[2])));
  } finally {
    await close();
  }
}
