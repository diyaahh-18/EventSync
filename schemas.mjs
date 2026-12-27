import { z } from "zod";
export const details = z
  .object({
    venue: z
      .string()
      .trim()
      .min(1)
      .max(60)
      .regex(/^[^\p{Cc}\p{Cf}<>]+$/u),
    date: z.string().date(),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  })
  .strict();
const plain = (length) =>
  z
    .string()
    .trim()
    .max(length)
    .regex(/^[^\p{Cc}\p{Cf}<>]*$/u);
export const samples = z
  .object({
    venue: details.shape.venue.optional(),
    time: plain(60).optional(),
    date: plain(60).optional(),
  })
  .strict();
const poster = z.string().min(40).max(2800000).optional();
export const profile = z
  .object({
    name: plain(50).min(1),
    organizer: plain(60).min(1),
    description: plain(250),
    contact: plain(100),
  })
  .strict();
export const boardId = z.string().regex(/^[a-f0-9]{8}$/);
const base = { id: boardId, revision: z.number().int().positive() };
export const command = z.discriminatedUnion("action", [
  z
    .object({
      ...base,
      action: z.literal("check"),
      index: z.number().int().min(0).max(3),
      samples,
      poster,
    })
    .strict(),
  z
    .object({
      ...base,
      action: z.literal("create"),
      profile,
      details,
      poster,
      samples: samples.optional(),
    })
    .strict(),
  z
    .object({
      ...base,
      action: z.literal("manage"),
      profile,
      details,
      reason: plain(160).optional(),
    })
    .strict(),
  z
    .object({
      ...base,
      action: z.literal("copy"),
      index: z.number().int().min(0).max(3),
      details,
    })
    .strict(),
  ...[
    "share",
    "unshare",
    "archive",
    "restore",
    "all",
    "reset",
    "late",
    "proof",
  ].map((action) => z.object({ ...base, action: z.literal(action) }).strict()),
  z
    .object({
      ...base,
      action: z.literal("judge"),
      scenario: z.enum(["venue", "date", "time"]).optional(),
    })
    .strict(),
  z.object({ ...base, action: z.literal("approve"), details }).strict(),
  z
    .object({
      ...base,
      action: z.literal("fix"),
      index: z.number().int().min(0).max(3),
    })
    .strict(),
]);
export class Failure extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
